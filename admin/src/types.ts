export type ReportStatus = 'active' | 'resolved' | 'dismissed';
export type ReportSeverity = 'low' | 'medium' | 'high';

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  is_admin?: boolean;
}

export interface AdminStats {
  totals: {
    reports: number;
    active_reports: number;
    resolved_reports: number;
    dismissed_reports: number;
    users: number;
    votes: number;
  };
  by_category: { category: string; total: number }[];
  by_severity: { severity: string; total: number }[];
}

export interface AdminReport {
  id: number;
  category: string;
  severity: ReportSeverity | string;
  note: string | null;
  latitude: number;
  longitude: number;
  status: ReportStatus;
  confirms_count: number;
  disputes_count: number;
  created_at: string;
  user: { id: number; name: string } | null;
}

export interface PaginatedReports {
  data: AdminReport[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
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

export const STATUS_LABELS: Record<ReportStatus, string> = {
  active: 'Actif',
  resolved: 'Résolu',
  dismissed: 'Rejeté',
};