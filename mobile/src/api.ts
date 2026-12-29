import * as SecureStore from 'expo-secure-store';
import type {
  DemoNode,
  HazardCategory,
  HazardReport,
  ReportStatus,
  RouteComparison,
  Severity,
  User,
  VoteChoice,
  WalkabilityScore,
} from './types';

const TOKEN_KEY = 'derb_auth_token';

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  isOffline: boolean;
  fieldErrors?: Record<string, string[]>;

  constructor(
    message: string,
    options: { status?: number; isOffline?: boolean; fieldErrors?: Record<string, string[]> } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status ?? 0;
    this.isOffline = options.isOffline ?? false;
    this.fieldErrors = options.fieldErrors;
  }
}

export async function getStoredToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setStoredToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearStoredToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // Ignore storage deletion failures during logout cleanup.
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(
      "URL de l'API manquante. Définissez EXPO_PUBLIC_API_URL dans mobile/.env.",
      { isOffline: true }
    );
  }

  const { method = 'GET', body, auth = true, timeoutMs = 10000 } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let hadToken = false;
  if (auth) {
    const token = await getStoredToken();
    if (token) {
      hadToken = true;
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    throw new ApiError(
      isTimeout
        ? 'Le serveur met trop de temps à répondre. Veuillez réessayer.'
        : 'Impossible de joindre le serveur. Vérifiez votre connexion Wi-Fi et que l’API est démarrée.',
      { isOffline: !isTimeout }
    );
  } finally {
    clearTimeout(timer);
  }

  let data: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && auth && hadToken) {
      unauthorizedHandler?.();
    }

    const payload = (data && typeof data === 'object' ? data : {}) as {
      message?: string;
      error?: string;
      errors?: Record<string, string[]>;
    };
    const message =
      response.status === 429
        ? 'Trop de requêtes. Veuillez patienter un instant.'
        : payload.error ||
          payload.message ||
          (response.status === 401
            ? 'Session expirée ou identifiants invalides.'
            : response.status === 403
              ? 'Action non autorisée.'
              : response.status === 422
                ? 'Veuillez vérifier les informations saisies.'
                : 'Une erreur serveur est survenue.');
    throw new ApiError(message, {
      status: response.status,
      fieldErrors: payload.errors,
    });
  }

  return data as T;
}

function normalizeReport(raw: Record<string, unknown>): HazardReport {
  let latitude = Number(raw.latitude ?? 0);
  let longitude = Number(raw.longitude ?? 0);

  if ((!latitude && !longitude) && typeof raw.location === 'string') {
    const match = raw.location.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
    if (match) {
      longitude = Number(match[1]);
      latitude = Number(match[2]);
    }
  } else if ((!latitude && !longitude) && raw.location && typeof raw.location === 'object') {
    const loc = raw.location as { lat?: number; lng?: number; latitude?: number; longitude?: number };
    latitude = Number(loc.lat ?? loc.latitude ?? 0);
    longitude = Number(loc.lng ?? loc.longitude ?? 0);
  }

  return {
    id: Number(raw.id),
    user_id: raw.user_id === null || raw.user_id === undefined ? null : Number(raw.user_id),
    category: raw.category as HazardCategory,
    severity: raw.severity as Severity,
    note: typeof raw.note === 'string' ? raw.note : null,
    latitude,
    longitude,
    status: typeof raw.status === 'string' ? (raw.status as ReportStatus) : undefined,
    confirms_count: (() => {
      if (raw.confirms_count === null || raw.confirms_count === undefined || raw.confirms_count === '') return undefined;
      const n = Number(raw.confirms_count);
      return Number.isFinite(n) ? n : undefined;
    })(),
    disputes_count: (() => {
      if (raw.disputes_count === null || raw.disputes_count === undefined || raw.disputes_count === '') return undefined;
      const n = Number(raw.disputes_count);
      return Number.isFinite(n) ? n : undefined;
    })(),
    user_vote: (raw.user_vote as VoteChoice | null | undefined) ?? null,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : undefined,
    expires_at: typeof raw.expires_at === 'string' ? raw.expires_at : null,
    user: (raw.user as Pick<User, 'id' | 'name'> | null | undefined) ?? null,
  };
}

export const api = {
  async register(input: {
    name: string;
    email: string;
    password: string;
    consent: boolean;
  }): Promise<{ user: User; token: string }> {
    return request('/api/register', {
      method: 'POST',
      auth: false,
      body: {
        name: input.name,
        email: input.email,
        password: input.password,
        password_confirmation: input.password,
        consent: input.consent,
      },
    });
  },

  async login(input: { email: string; password: string }): Promise<{ user: User; token: string }> {
    return request('/api/login', {
      method: 'POST',
      auth: false,
      body: input,
    });
  },

  async me(): Promise<User> {
    return request('/api/me');
  },

  async logout(): Promise<void> {
    await request('/api/logout', { method: 'POST' });
  },

  async deleteAccount(): Promise<void> {
    await request('/api/account', { method: 'DELETE' });
  },

  async listReports(params?: { lat?: number; lng?: number; radius?: number }): Promise<HazardReport[]> {
    const query =
      params?.lat !== undefined && params?.lng !== undefined
        ? `/api/reports/near?lat=${encodeURIComponent(params.lat)}&lng=${encodeURIComponent(
            params.lng
          )}&radius=${encodeURIComponent(params.radius ?? 5)}`
        : '/api/reports';

    const result = await request<{ data?: Record<string, unknown>[] } | Record<string, unknown>[]>(
      query,
      { auth: true }
    );
    const items = Array.isArray(result) ? result : result.data ?? [];
    return items.map(normalizeReport);
  },

  async getReport(id: number): Promise<HazardReport> {
    const raw = await request<Record<string, unknown>>(`/api/reports/${id}`, { auth: true });
    return normalizeReport(raw);
  },

  async createReport(input: {
    category: HazardCategory;
    severity: Severity;
    note?: string;
    lat: number;
    lng: number;
  }): Promise<HazardReport> {
    const raw = await request<Record<string, unknown>>('/api/reports', {
      method: 'POST',
      body: {
        category: input.category,
        severity: input.severity,
        note: input.note?.trim() || null,
        location: {
          lat: input.lat,
          lng: input.lng,
        },
      },
    });
    return normalizeReport(raw);
  },

  async voteReport(
    reportId: number,
    vote: VoteChoice
  ): Promise<{
    message: string;
    user_vote?: VoteChoice | null;
    confirms_count?: number;
    disputes_count?: number;
  }> {
    return request(`/api/reports/${reportId}/vote`, {
      method: 'POST',
      body: { vote },
    });
  },

  async getScore(lat: number, lng: number, radiusKm = 1.5): Promise<WalkabilityScore> {
    return request(
      `/api/score?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&radius=${encodeURIComponent(radiusKm)}`,
      { auth: false }
    );
  },

  async getDemoGraph(): Promise<{ is_demo: boolean; demo_label: string; nodes: DemoNode[] }> {
    return request('/api/demo-graph', { auth: false });
  },

  async getRoutes(fromId: number, toId: number): Promise<RouteComparison> {
    return request(
      `/api/routes?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`,
      { auth: false }
    );
  },
};