export type HazardCategory =
  | 'broken_sidewalk'
  | 'blocked_sidewalk'
  | 'parked_car'
  | 'construction'
  | 'no_ramp'
  | 'poor_lighting'
  | 'unsafe_crossing';

export type Severity = 'low' | 'medium' | 'high';

export type VoteChoice = 'confirm' | 'dispute';

export type ReportStatus = 'active' | 'resolved' | 'dismissed' | 'rejected' | 'hidden' | 'expired';

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface HazardReport {
  id: number;
  user_id: number | null;
  category: HazardCategory;
  severity: Severity;
  note: string | null;
  latitude: number;
  longitude: number;
  status?: ReportStatus;
  confirms_count?: number;
  disputes_count?: number;
  user_vote?: VoteChoice | null;
  created_at?: string;
  expires_at?: string | null;
  user?: Pick<User, 'id' | 'name'> | null;
}

export const HAZARD_CATEGORIES: { value: HazardCategory; label: string; shortLabel: string }[] = [
  { value: 'broken_sidewalk', label: 'Trottoir dégradé', shortLabel: 'Trottoir' },
  { value: 'blocked_sidewalk', label: 'Trottoir obstrué', shortLabel: 'Obstrué' },
  { value: 'parked_car', label: 'Véhicule garé', shortLabel: 'Stationnement' },
  { value: 'construction', label: 'Travaux', shortLabel: 'Travaux' },
  { value: 'no_ramp', label: 'Absence de rampe', shortLabel: 'Sans rampe' },
  { value: 'poor_lighting', label: 'Éclairage insuffisant', shortLabel: 'Éclairage' },
  { value: 'unsafe_crossing', label: 'Traversée difficile', shortLabel: 'Traversée' },
];

export const SEVERITY_OPTIONS: { value: Severity; label: string; color: string }[] = [
  { value: 'low', label: 'Faible', color: '#0F766E' },
  { value: 'medium', label: 'Modérée', color: '#B45309' },
  { value: 'high', label: 'Élevée', color: '#C2410C' },
];

export function getCategoryLabel(category: HazardCategory): string {
  return HAZARD_CATEGORIES.find((c) => c.value === category)?.label ?? category;
}

export function getSeverityLabel(severity: Severity): string {
  return SEVERITY_OPTIONS.find((s) => s.value === severity)?.label ?? severity;
}

export function getSeverityColor(severity: Severity): string {
  return SEVERITY_OPTIONS.find((s) => s.value === severity)?.color ?? '#0F766E';
}

export interface WalkabilityScore {
  score: number;
  confidence: number;
  reports_count: number;
  votes_count: number;
  has_sufficient_data: boolean;
  disclaimer: string;
}

export interface DemoNode {
  id: number;
  code: string;
  name: string;
  district: string;
  latitude: number;
  longitude: number;
}

export interface RoutePoint {
  latitude: number;
  longitude: number;
}

export interface RouteHazard {
  id: number;
  category: HazardCategory;
  severity: Severity;
  latitude: number;
  longitude: number;
  confirms_count: number;
  disputes_count: number;
}

export interface ComputedRoute {
  type: 'fastest' | 'comfortable';
  label: string;
  distance_m: number;
  estimated_minutes: number;
  hazards_count: number;
  score: number;
  confidence: number;
  coordinates: { id: number; name: string; latitude: number; longitude: number }[];
  path?: RoutePoint[];
  hazards?: RouteHazard[];
}

export interface RouteComparison {
  is_demo: boolean;
  demo_label: string;
  disclaimer: string;
  from: DemoNode;
  to: DemoNode;
  fastest: ComputedRoute;
  comfortable: ComputedRoute;
}