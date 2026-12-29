import type { AdminReport, AdminStats, AdminUser, PaginatedReports, ReportStatus } from './types';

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

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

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
  logout(): Promise<void> {
    return request('/api/logout', { method: 'POST' });
  },
  stats(): Promise<AdminStats> {
    return request('/api/admin/stats');
  },
  reports(status?: ReportStatus | '', page = 1): Promise<PaginatedReports> {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (page > 1) params.set('page', String(page));
    const q = params.toString() ? `?${params.toString()}` : '';
    return request(`/api/admin/reports${q}`);
  },
  moderate(id: number, status: ReportStatus): Promise<AdminReport> {
    return request(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },
};