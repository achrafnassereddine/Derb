import type {
  AdminReportDetail,
  AdminStats,
  AdminUser,
  BulkAction,
  MapPayload,
  PaginatedReports,
  ReportFilters,
  ReportSeverity,
  ReportStatus,
} from './types';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const TOKEN_KEY = 'derb_admin_token';

export class AdminApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
  }
}

export function getToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}

function buildFilterParams(filters: Partial<ReportFilters>, includePaging = true): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.category) params.set('category', filters.category);
  if (filters.severity) params.set('severity', filters.severity);
  if (filters.disputed) params.set('disputed', '1');
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort);
  if (includePaging) {
    if (filters.page && filters.page > 1) params.set('page', String(filters.page));
    if (filters.perPage && filters.perPage !== 25) params.set('per_page', String(filters.perPage));
  }
  return params;
}

async function request<T>(path: string, options: RequestInit = {}, timeoutMs = 15000): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AdminApiError('Délai d’attente dépassé. Vérifiez que l’API répond.', 0);
    }
    throw new AdminApiError('Impossible de joindre le serveur API.', 0);
  } finally {
    window.clearTimeout(timer);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AdminApiError(
      data.error || data.message || `Erreur HTTP ${response.status}`,
      response.status
    );
  }
  return data as T;
}

export const adminApi = {
  login(email: string, password: string): Promise<{ user: AdminUser; token: string }> {
    return request('/api/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  me(): Promise<AdminUser> {
    return request('/api/me');
  },
  logout(): Promise<void> {
    return request('/api/logout', { method: 'POST' });
  },
  stats(): Promise<AdminStats> {
    return request('/api/admin/stats');
  },
  reports(filters: ReportFilters): Promise<PaginatedReports> {
    const q = buildFilterParams(filters, true).toString();
    return request(`/api/admin/reports${q ? `?${q}` : ''}`);
  },
  reportDetail(id: number): Promise<AdminReportDetail> {
    return request(`/api/admin/reports/${id}`);
  },
  updateReport(
    id: number,
    payload: {
      status?: ReportStatus;
      severity?: ReportSeverity;
      extend_days?: number;
      moderation_note?: string;
    }
  ): Promise<AdminReportDetail> {
    return request(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  bulkModerate(
    ids: number[],
    action: BulkAction,
    note?: string
  ): Promise<{ updated: number; skipped: number }> {
    return request('/api/admin/reports/bulk', {
      method: 'POST',
      body: JSON.stringify({ ids, action, note }),
    });
  },
  deleteReport(id: number, note?: string): Promise<void> {
    return request(`/api/admin/reports/${id}`, {
      method: 'DELETE',
      body: note ? JSON.stringify({ note }) : undefined,
    });
  },
  restoreReport(id: number): Promise<AdminReportDetail> {
    return request(`/api/admin/reports/${id}/restore`, { method: 'POST' });
  },
  mapData(filters: Partial<ReportFilters>): Promise<MapPayload> {
    const q = buildFilterParams(filters, false).toString();
    return request(`/api/admin/map${q ? `?${q}` : ''}`);
  },
  async exportCsv(filters: ReportFilters): Promise<void> {
    const token = getToken();
    const q = buildFilterParams(filters, false).toString();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30000);

    let response: Response;
    try {
      response = await fetch(`${API_BASE}/api/admin/reports/export${q ? `?${q}` : ''}`, {
        headers: {
          Accept: 'text/csv',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: controller.signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new AdminApiError('L’export CSV a expiré. Réessayez avec un filtre plus précis.', 0);
      }
      throw new AdminApiError('Impossible de joindre le serveur API pour l’export.', 0);
    } finally {
      window.clearTimeout(timer);
    }

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new AdminApiError(
        data.error || data.message || `Export impossible (${response.status})`,
        response.status
      );
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `derb-signalements-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};