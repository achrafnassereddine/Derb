export type ReportStatus = 'active' | 'resolved' | 'dismissed';
export type ReportFilterStatus = '' | 'active' | 'expired' | 'resolved' | 'dismissed' | 'trashed';
export type ReportSeverity = 'low' | 'medium' | 'high';
export type ReportSort =
  | 'newest'
  | 'oldest'
  | 'severity'
  | 'most_disputed'
  | 'most_confirmed'
  | 'expiring_soon';
export type BulkAction = 'resolve' | 'dismiss' | 'reactivate' | 'delete';
export type AdminView = 'overview' | 'queue' | 'map';

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  is_admin?: boolean;
}

export interface ModerationLog {
  id: number;
  report_id: number;
  admin_id: number | null;
  action: 'status_changed' | 'severity_changed' | 'expiry_extended' | 'trashed' | 'restored' | string;
  from_value: string | null;
  to_value: string | null;
  note: string | null;
  created_at: string;
  admin?: { id: number; name: string } | null;
  report?: { id: number; category: string; status: string; deleted_at?: string | null } | null;
}

export interface AdminStats {
  totals: {
    reports: number;
    active_reports: number;
    expired_reports: number;
    resolved_reports: number;
    dismissed_reports: number;
    trashed_reports: number;
    high_severity_active: number;
    disputed_active: number;
    users: number;
    votes: number;
  };
  by_status: { status: string; total: number }[];
  by_category: { category: string; total: number }[];
  by_severity: { severity: string; total: number }[];
  trend_14d: { date: string; count: number }[];
  recent_activity: ModerationLog[];
}

export interface AdminReport {
  id: number;
  category: string;
  severity: ReportSeverity | string;
  note: string | null;
  latitude: number;
  longitude: number;
  status: ReportStatus;
  is_expired?: boolean;
  confirms_count: number;
  disputes_count: number;
  moderation_logs_count?: number;
  created_at: string;
  expires_at: string | null;
  deleted_at?: string | null;
  user: { id: number; name: string; email?: string } | null;
}

export interface AdminReportDetail extends AdminReport {
  moderation_logs: ModerationLog[];
}

export interface PaginatedReports {
  data: AdminReport[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface ReportFilters {
  status: ReportFilterStatus;
  category: string;
  severity: string;
  disputed: boolean;
  q: string;
  sort: ReportSort;
  page: number;
  perPage: number;
}

export interface MapNode {
  id: number;
  code: string;
  name: string;
  district: string;
  latitude: number;
  longitude: number;
}

export interface MapEdge {
  id: number;
  from_node_id: number;
  to_node_id: number;
  distance_m: number;
  is_lit: boolean;
  waypoints: [number, number][] | null;
}

export interface MapReport {
  id: number;
  category: string;
  severity: ReportSeverity | string;
  status: ReportStatus;
  is_expired: boolean;
  latitude: number;
  longitude: number;
  note: string | null;
  confirms_count: number;
  disputes_count: number;
  user_name: string;
  created_at: string | null;
  expires_at: string | null;
}

export interface MapPayload {
  nodes: MapNode[];
  edges: MapEdge[];
  reports: MapReport[];
}

export const CATEGORY_LABELS: Record<string, string> = {
  broken_sidewalk: 'Trottoir dégradé',
  blocked_sidewalk: 'Trottoir obstrué',
  parked_car: 'Véhicule garé',
  construction: 'Travaux',
  no_ramp: 'Absence de rampe',
  poor_lighting: 'Éclairage insuffisant',
  unsafe_crossing: 'Traversée difficile',
};

export const SEVERITY_LABELS: Record<string, string> = {
  low: 'Faible',
  medium: 'Modérée',
  high: 'Élevée',
};

export const STATUS_LABELS: Record<string, string> = {
  active: 'Actif',
  expired: 'Expiré',
  resolved: 'Résolu',
  dismissed: 'Rejeté',
  trashed: 'Corbeille',
};

export const ACTION_LABELS: Record<string, string> = {
  status_changed: 'Statut modifié',
  severity_changed: 'Gravité ajustée',
  expiry_extended: 'Expiration prolongée',
  trashed: 'Mis en corbeille',
  restored: 'Restauré',
};

export function formatValueLabel(action: string, val: string | null): string {
  if (!val) return '—';
  if (action === 'severity_changed') return SEVERITY_LABELS[val] ?? val;
  if (action === 'status_changed' || action === 'trashed' || action === 'restored') {
    return STATUS_LABELS[val] ?? val;
  }
  return val;
}