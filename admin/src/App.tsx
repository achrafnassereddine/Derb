import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AdminApiError, adminApi, clearToken, getToken, setToken } from './api';
import { CasablancaMap } from './components/CasablancaMap';
import {
  IconCheck,
  IconClose,
  IconDownload,
  IconExternal,
  IconGrid,
  IconList,
  IconLogout,
  IconMap,
  IconMoon,
  IconRefresh,
  IconRestore,
  IconSearch,
  IconSun,
  IconTrash,
} from './components/Icons';
import {
  ACTION_LABELS,
  CATEGORY_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  formatValueLabel,
  type AdminReport,
  type AdminReportDetail,
  type AdminStats,
  type AdminUser,
  type AdminView,
  type BulkAction,
  type MapPayload,
  type ReportFilterStatus,
  type ReportFilters,
  type ReportSeverity,
  type ReportSort,
  type ReportStatus,
} from './types';

const DEFAULT_FILTERS: ReportFilters = {
  status: '',
  category: '',
  severity: '',
  disputed: false,
  q: '',
  sort: 'newest',
  page: 1,
  perPage: 25,
};

const THEME_KEY = 'derb_admin_theme';

function effectiveStatusKey(report: { status: string; is_expired?: boolean; deleted_at?: string | null }): string {
  if (report.deleted_at) return 'trashed';
  if (report.is_expired) return 'expired';
  return report.status;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function osmUrl(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
}

export function App() {
  const [authenticated, setAuthenticated] = useState(Boolean(getToken()));
  const [checkingSession, setCheckingSession] = useState(Boolean(getToken()));
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [view, setView] = useState<AdminView>('overview');

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  // Auth form
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Overview data
  const [stats, setStats] = useState<AdminStats | null>(null);

  // Queue data
  const [filters, setFilters] = useState<ReportFilters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [lastPage, setLastPage] = useState(1);
  const [totalReports, setTotalReports] = useState(0);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [busyRowIds, setBusyRowIds] = useState<Set<number>>(() => new Set());
  const [confirmDismissRowId, setConfirmDismissRowId] = useState<number | null>(null);

  // Map data
  const [mapFilters, setMapFilters] = useState<Pick<ReportFilters, 'status' | 'category' | 'severity' | 'disputed'>>({
    status: 'active',
    category: '',
    severity: '',
    disputed: false,
  });
  const [mapData, setMapData] = useState<MapPayload | null>(null);

  // Drawer
  const [drawerReportId, setDrawerReportId] = useState<number | null>(null);
  const [drawerDetail, setDrawerDetail] = useState<AdminReportDetail | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerBusy, setDrawerBusy] = useState(false);
  const [drawerNote, setDrawerNote] = useState('');
  const [confirmTrash, setConfirmTrash] = useState(false);

  // Status feedback
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; kind: 'ok' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const drawerReportIdRef = useRef<number | null>(null);
  const drawerRequestIdRef = useRef(0);
  const queueRequestIdRef = useRef(0);
  const mapRequestIdRef = useRef(0);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const showToast = useCallback((message: string, kind: 'ok' | 'error' = 'ok') => {
    setToast({ message, kind });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const closeDrawer = useCallback(() => {
    drawerRequestIdRef.current += 1;
    drawerReportIdRef.current = null;
    setDrawerReportId(null);
    setDrawerDetail(null);
    setDrawerLoading(false);
    setConfirmTrash(false);
    const prev = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prev && prev.isConnected) {
      window.requestAnimationFrame(() => prev.focus());
    }
  }, []);

  const expireSession = useCallback((message: string) => {
    queueRequestIdRef.current += 1;
    mapRequestIdRef.current += 1;
    clearToken();
    setAuthenticated(false);
    setAdminUser(null);
    setStats(null);
    setReports([]);
    setMapData(null);
    closeDrawer();
    setSelectedIds([]);
    setBusyRowIds(new Set());
    setConfirmBulkDelete(false);
    setConfirmDismissRowId(null);
    setError(message);
  }, [closeDrawer]);

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof AdminApiError && err.status === 401) {
        expireSession('Session expirée. Veuillez vous reconnecter.');
        return;
      }
      if (err instanceof AdminApiError && err.status === 403) {
        expireSession('Accès réservé aux administrateurs.');
        return;
      }
      const msg = err instanceof Error ? err.message : fallback;
      setError(msg);
      showToast(msg, 'error');
    },
    [expireSession, showToast]
  );

  // Verify existing session on mount
  useEffect(() => {
    if (!getToken()) {
      setCheckingSession(false);
      return;
    }
    void (async () => {
      try {
        const me = await adminApi.me();
        if (!me.is_admin) {
          await adminApi.logout().catch(() => {});
          expireSession('Accès réservé aux administrateurs.');
          return;
        }
        setAdminUser(me);
        setAuthenticated(true);
      } catch (err) {
        handleApiError(err, 'Session invalide.');
      } finally {
        setCheckingSession(false);
      }
    })();
  }, [expireSession, handleApiError]);

  // Debounce search input -> filters.q
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((prev) => (prev.q === searchInput ? prev : { ...prev, q: searchInput, page: 1 }));
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setConfirmBulkDelete(false);
  }, [selectedIds, filters]);

  useEffect(() => {
    setConfirmDismissRowId(null);
  }, [filters]);

  // Drawer Escape, focus trap & body scroll lock
  useEffect(() => {
    if (drawerReportId === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    drawerCloseRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !drawerBusy) {
        closeDrawer();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [closeDrawer, drawerBusy, drawerReportId]);

  const loadStats = useCallback(async () => {
    try {
      const data = await adminApi.stats();
      setStats(data);
    } catch (err) {
      handleApiError(err, 'Impossible de charger les statistiques.');
    }
  }, [handleApiError]);

  const loadQueue = useCallback(
    async (nextFilters: ReportFilters) => {
      const reqId = ++queueRequestIdRef.current;
      setLoading(true);
      setError(null);
      try {
        const res = await adminApi.reports(nextFilters);
        if (queueRequestIdRef.current !== reqId) return;
        setReports(res.data);
        setLastPage(res.last_page ?? 1);
        setTotalReports(res.total ?? res.data.length);
        setSelectedIds((prev) => prev.filter((id) => res.data.some((r) => r.id === id)));
      } catch (err) {
        if (queueRequestIdRef.current !== reqId) return;
        handleApiError(err, 'Impossible de charger les signalements.');
      } finally {
        if (queueRequestIdRef.current === reqId) setLoading(false);
      }
    },
    [handleApiError]
  );

  const loadMap = useCallback(
    async (mf: typeof mapFilters) => {
      const reqId = ++mapRequestIdRef.current;
      setLoading(true);
      setError(null);
      try {
        const res = await adminApi.mapData(mf);
        if (mapRequestIdRef.current !== reqId) return;
        setMapData(res);
      } catch (err) {
        if (mapRequestIdRef.current !== reqId) return;
        handleApiError(err, 'Impossible de charger la carte.');
      } finally {
        if (mapRequestIdRef.current === reqId) setLoading(false);
      }
    },
    [handleApiError]
  );

  const refreshActiveView = useCallback(async () => {
    setError(null);
    if (view === 'queue') {
      await Promise.all([loadStats(), loadQueue(filters)]);
    } else if (view === 'map') {
      await Promise.all([loadStats(), loadMap(mapFilters)]);
    } else {
      setLoading(true);
      try {
        await loadStats();
      } finally {
        setLoading(false);
      }
    }
  }, [filters, loadMap, loadQueue, loadStats, mapFilters, view]);

  useEffect(() => {
    if (!authenticated || checkingSession) return;
    void loadStats();
  }, [authenticated, checkingSession, loadStats]);

  useEffect(() => {
    if (!authenticated || checkingSession || view !== 'queue') return;
    void loadQueue(filters);
  }, [authenticated, checkingSession, filters, loadQueue, view]);

  useEffect(() => {
    if (!authenticated || checkingSession || view !== 'map') return;
    void loadMap(mapFilters);
  }, [authenticated, checkingSession, loadMap, mapFilters, view]);

  const openDrawer = useCallback(
    async (id: number) => {
      if (drawerReportIdRef.current === null && document.activeElement instanceof HTMLElement) {
        previousFocusRef.current = document.activeElement;
      }
      const reqId = ++drawerRequestIdRef.current;
      drawerReportIdRef.current = id;
      setDrawerReportId(id);
      setDrawerDetail(null);
      setDrawerLoading(true);
      setDrawerNote('');
      setConfirmTrash(false);
      try {
        const detail = await adminApi.reportDetail(id);
        if (drawerRequestIdRef.current !== reqId) return;
        setDrawerDetail(detail);
      } catch (err) {
        if (drawerRequestIdRef.current !== reqId) return;
        handleApiError(err, 'Impossible de charger le détail.');
        closeDrawer();
      } finally {
        if (drawerRequestIdRef.current === reqId) setDrawerLoading(false);
      }
    },
    [closeDrawer, handleApiError]
  );

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.login(email, password);
      setToken(res.token);
      const currentUser = res.user.is_admin === undefined ? await adminApi.me() : res.user;
      if (!currentUser.is_admin) {
        await adminApi.logout().catch(() => {});
        clearToken();
        setError('Accès réservé aux administrateurs.');
        return;
      }
      setAdminUser(currentUser);
      setPassword('');
      setView('overview');
      setAuthenticated(true);
    } catch (err) {
      clearToken();
      setError(err instanceof Error ? err.message : 'Connexion impossible.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    queueRequestIdRef.current += 1;
    mapRequestIdRef.current += 1;
    await adminApi.logout().catch(() => {});
    clearToken();
    setAuthenticated(false);
    setAdminUser(null);
    setStats(null);
    setReports([]);
    setMapData(null);
    closeDrawer();
    setBusyRowIds(new Set());
    setConfirmDismissRowId(null);
    setError(null);
  };

  const handleDrawerUpdate = async (
    payload: { status?: ReportStatus; severity?: ReportSeverity; extend_days?: number },
    successMsg: string
  ) => {
    if (!drawerDetail || drawerBusy) return;
    const targetId = drawerDetail.id;
    setDrawerBusy(true);
    try {
      const updated = await adminApi.updateReport(targetId, {
        ...payload,
        moderation_note: drawerNote.trim() || undefined,
      });
      if (drawerReportIdRef.current === targetId) {
        setDrawerDetail(updated);
        setDrawerNote('');
      }
      showToast(successMsg);
      await refreshActiveView();
    } catch (err) {
      handleApiError(err, 'Mise à jour impossible.');
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleDrawerTrash = async () => {
    if (!drawerDetail || drawerBusy) return;
    const targetId = drawerDetail.id;
    setDrawerBusy(true);
    try {
      await adminApi.deleteReport(targetId, drawerNote.trim() || undefined);
      if (drawerReportIdRef.current === targetId) {
        closeDrawer();
      }
      showToast('Signalement déplacé dans la corbeille.');
      await refreshActiveView();
    } catch (err) {
      handleApiError(err, 'Suppression impossible.');
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleDrawerRestore = async () => {
    if (!drawerDetail || drawerBusy) return;
    const targetId = drawerDetail.id;
    setDrawerBusy(true);
    try {
      const restored = await adminApi.restoreReport(targetId);
      if (drawerReportIdRef.current === targetId) {
        setDrawerDetail(restored);
      }
      showToast('Signalement restauré.');
      await refreshActiveView();
    } catch (err) {
      handleApiError(err, 'Restauration impossible.');
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleQuickStatus = async (id: number, status: ReportStatus) => {
    if (busyRowIds.has(id)) return;
    setBusyRowIds((prev) => new Set(prev).add(id));
    setConfirmDismissRowId((prev) => (prev === id ? null : prev));
    try {
      await adminApi.updateReport(id, { status });
      showToast(`Statut mis à jour : ${STATUS_LABELS[status]}.`);
      await refreshActiveView();
    } catch (err) {
      handleApiError(err, 'Modération impossible.');
    } finally {
      setBusyRowIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleBulk = async (action: BulkAction) => {
    if (selectedIds.length === 0) return;
    setLoading(true);
    setConfirmBulkDelete(false);
    try {
      const res = await adminApi.bulkModerate(selectedIds, action);
      setSelectedIds([]);
      showToast(`${res.updated} signalement(s) mis à jour${res.skipped > 0 ? ` (${res.skipped} ignoré(s))` : ''}.`);
      await refreshActiveView();
    } catch (err) {
      handleApiError(err, 'Action groupée impossible.');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await adminApi.exportCsv(filters);
      showToast('Export CSV téléchargé.');
    } catch (err) {
      handleApiError(err, 'Export impossible.');
    } finally {
      setExporting(false);
    }
  };

  const jumpToQueue = (partial: Partial<ReportFilters>) => {
    setFilters({ ...DEFAULT_FILTERS, ...partial });
    setSearchInput(partial.q ?? '');
    setView('queue');
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === reports.length && reports.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(reports.map((r) => r.id));
    }
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  if (checkingSession) {
    return (
      <div className="auth-wrap">
        <div className="card auth-card" style={{ textAlign: 'center' }}>
          <p style={{ color: 'var(--text-subtle)', margin: 0 }}>Vérification de la session...</p>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="auth-wrap">
        <form className="card auth-card" onSubmit={(e) => void handleLogin(e)}>
          <div className="brand" style={{ padding: 0, marginBottom: 22 }}>
            <div className="monogram">D</div>
            <div>
              <h1>DERB</h1>
              <p>Centre d’opérations & modération · Casablanca</p>
            </div>
          </div>

          {error && <div className="error-box" role="alert">{error}</div>}

          <label className="label" htmlFor="email">Adresse e-mail administrateur</label>
          <input
            id="email"
            className="input"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@derb.local"
          />

          <label className="label" htmlFor="password">Mot de passe</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              id="password"
              className="input"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-secondary"
              aria-pressed={showPassword}
              aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              onClick={() => setShowPassword((s) => !s)}
            >
              {showPassword ? 'Masquer' : 'Voir'}
            </button>
          </div>

          <button
            className="btn btn-primary"
            type="submit"
            disabled={loading}
            style={{ width: '100%', marginTop: 20 }}
          >
            {loading ? 'Connexion...' : 'Se connecter'}
          </button>
        </form>
      </div>
    );
  }

  const maxCat = Math.max(1, ...(stats?.by_category.map((c) => c.total) ?? [1]));
  const maxTrend = Math.max(1, ...(stats?.trend_14d.map((d) => d.count) ?? [1]));
  const statusTotal = Math.max(1, stats?.by_status.reduce((acc, s) => acc + s.total, 0) ?? 1);
  const statusColor: Record<string, string> = {
    active: 'var(--primary)',
    expired: 'var(--warning)',
    resolved: 'var(--text-subtle)',
    dismissed: 'var(--danger)',
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="monogram">D</div>
          <div>
            <h1>DERB</h1>
            <p>Opérations · Casablanca</p>
          </div>
        </div>

        <nav className="nav" aria-label="Navigation principale">
          <button
            className={`nav-item ${view === 'overview' ? 'active' : ''}`}
            aria-current={view === 'overview' ? 'page' : undefined}
            onClick={() => setView('overview')}
          >
            <IconGrid />
            Vue d’ensemble
          </button>
          <button
            className={`nav-item ${view === 'queue' ? 'active' : ''}`}
            aria-current={view === 'queue' ? 'page' : undefined}
            onClick={() => setView('queue')}
          >
            <IconList />
            File de modération
            {(stats?.totals.disputed_active ?? 0) > 0 && (
              <span className="nav-badge" title="Actifs contestés">
                {stats?.totals.disputed_active}
              </span>
            )}
          </button>
          <button
            className={`nav-item ${view === 'map' ? 'active' : ''}`}
            aria-current={view === 'map' ? 'page' : undefined}
            onClick={() => setView('map')}
          >
            <IconMap />
            Carte corridors
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="admin-chip">
            <strong>{adminUser?.name ?? 'Modérateur DERB'}</strong>
            <span>{adminUser?.email ?? 'Administrateur'}</span>
          </div>
          <div className="sidebar-actions">
            <button
              className="sidebar-btn"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title="Basculer le thème"
            >
              {theme === 'dark' ? <IconSun width={15} height={15} /> : <IconMoon width={15} height={15} />}
              {theme === 'dark' ? 'Clair' : 'Sombre'}
            </button>
            <button className="sidebar-btn" onClick={() => void handleLogout()}>
              <IconLogout width={15} height={15} />
              Sortir
            </button>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="page-header">
          <div>
            <h2>
              {view === 'overview'
                ? 'Vue d’ensemble'
                : view === 'queue'
                  ? 'File de modération'
                  : 'Carte des corridors & signalements'}
            </h2>
            <p>
              {view === 'overview'
                ? 'Indicateurs en temps réel et activité de modération.'
                : view === 'queue'
                  ? `${totalReports} signalement${totalReports > 1 ? 's' : ''} correspondant aux filtres.`
                  : 'Visualisation spatiale des 10 repères et 15 corridors de démonstration.'}
            </p>
          </div>

          <div className="actions">
            {view === 'queue' && (
              <button
                className="btn btn-secondary"
                onClick={() => void handleExport()}
                disabled={exporting}
              >
                <IconDownload width={16} height={16} />
                {exporting ? 'Export...' : 'Exporter CSV'}
              </button>
            )}
            <button
              className="btn btn-secondary"
              onClick={() => void refreshActiveView()}
              disabled={loading}
            >
              <IconRefresh width={16} height={16} />
              Actualiser
            </button>
          </div>
        </header>

        {error && <div className="error-box" role="alert">{error}</div>}

        {view === 'overview' && stats && (
          <>
            <section className="kpi-grid" aria-label="Indicateurs clés">
              <button
                className="card kpi-card"
                onClick={() => jumpToQueue({ status: 'active' })}
              >
                <div className="stat-value stat-accent-teal">{stats.totals.active_reports}</div>
                <div className="stat-label">Actifs en vigueur</div>
              </button>
              <button
                className="card kpi-card"
                onClick={() => jumpToQueue({ status: 'active', severity: 'high' })}
              >
                <div className="stat-value stat-accent-danger">{stats.totals.high_severity_active}</div>
                <div className="stat-label">Gravité élevée (actifs)</div>
              </button>
              <button
                className="card kpi-card"
                onClick={() => jumpToQueue({ status: 'active', disputed: true, sort: 'most_disputed' })}
              >
                <div className="stat-value stat-accent-warn">{stats.totals.disputed_active}</div>
                <div className="stat-label">Actifs contestés</div>
              </button>
              <button
                className="card kpi-card"
                onClick={() => jumpToQueue({ status: 'expired' })}
              >
                <div className="stat-value">{stats.totals.expired_reports}</div>
                <div className="stat-label">Expirés</div>
              </button>
              <button
                className="card kpi-card"
                onClick={() => jumpToQueue({ status: 'resolved' })}
              >
                <div className="stat-value">{stats.totals.resolved_reports}</div>
                <div className="stat-label">Résolus</div>
              </button>
              <button
                className="card kpi-card"
                onClick={() => jumpToQueue({ status: 'trashed' })}
              >
                <div className="stat-value">{stats.totals.trashed_reports}</div>
                <div className="stat-label">Corbeille</div>
              </button>
            </section>

            <section className="overview-grid">
              <div className="card">
                <div className="card-title-row">
                  <h3 className="card-title">Volume sur 14 jours</h3>
                  <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                    {stats.totals.users} utilisateurs · {stats.totals.votes} votes
                  </span>
                </div>
                <div className="trend-chart" role="img" aria-label="Signalements créés par jour sur 14 jours">
                  {stats.trend_14d.map((pt) => {
                    const pct = pt.count > 0 ? Math.max(8, Math.round((pt.count / maxTrend) * 100)) : 3;
                    return (
                      <div className="trend-col" key={pt.date} title={`${pt.date} : ${pt.count}`}>
                        <span className="trend-count">{pt.count > 0 ? pt.count : ''}</span>
                        <div
                          className={`trend-bar ${pt.count === 0 ? 'empty' : ''}`}
                          style={{ height: `${pct}%` }}
                        />
                        <span className="trend-date">{pt.date.slice(8)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="card">
                <div className="card-title-row">
                  <h3 className="card-title">Répartition par statut</h3>
                  <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                    {stats.totals.reports} total
                  </span>
                </div>
                <div className="stacked-bar">
                  {stats.by_status.map((s) =>
                    s.total > 0 ? (
                      <div
                        key={s.status}
                        style={{
                          width: `${(s.total / statusTotal) * 100}%`,
                          background: statusColor[s.status] ?? '#64748b',
                        }}
                        title={`${STATUS_LABELS[s.status]} : ${s.total}`}
                      />
                    ) : null
                  )}
                </div>
                <div className="status-legend">
                  {stats.by_status.map((s) => (
                    <div className="status-legend-item" key={s.status}>
                      <span>
                        <i className="dot" style={{ background: statusColor[s.status] ?? '#64748b' }} />
                        {STATUS_LABELS[s.status] ?? s.status}
                      </span>
                      <strong>{s.total}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="overview-grid">
              <div className="card">
                <div className="card-title-row">
                  <h3 className="card-title">Par catégorie</h3>
                  <div className="actions">
                    {stats.by_severity.map((s) => (
                      <span key={s.severity} className={`pill pill-sev-${s.severity}`}>
                        {SEVERITY_LABELS[s.severity] ?? s.severity} : {s.total}
                      </span>
                    ))}
                  </div>
                </div>
                {stats.by_category.length === 0 ? (
                  <p style={{ color: 'var(--text-subtle)', margin: 0 }}>Aucune donnée.</p>
                ) : (
                  stats.by_category.map((item) => (
                    <div className="bar-row" key={item.category}>
                      <span>{CATEGORY_LABELS[item.category] ?? item.category}</span>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{ width: `${Math.round((item.total / maxCat) * 100)}%` }}
                        />
                      </div>
                      <strong style={{ textAlign: 'right' }}>{item.total}</strong>
                    </div>
                  ))
                )}
              </div>

              <div className="card">
                <div className="card-title-row">
                  <h3 className="card-title">Activité récente</h3>
                </div>
                {stats.recent_activity.length === 0 ? (
                  <p style={{ color: 'var(--text-subtle)', margin: 0, fontSize: 13 }}>
                    Aucune action de modération enregistrée pour le moment.
                  </p>
                ) : (
                  <div className="activity-list">
                    {stats.recent_activity.map((log) => (
                      <button
                        key={log.id}
                        className="activity-item"
                        onClick={() => void openDrawer(log.report_id)}
                      >
                        <div>
                          <div className="activity-main">
                            <strong>#{log.report_id}</strong> · {ACTION_LABELS[log.action] ?? log.action}
                            {log.to_value ? ` → ${formatValueLabel(log.action, log.to_value)}` : ''}
                          </div>
                          <div className="activity-meta">
                            {log.admin?.name ?? 'Admin'} · {formatDateTime(log.created_at)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {view === 'queue' && (
          <section className="card">
            <div className="tabs-bar">
              <div className="tabs-row" role="tablist" aria-label="Filtrer par statut">
                {(
                  [
                    ['', 'Tous'],
                    ['active', 'Actifs'],
                    ['expired', 'Expirés'],
                    ['resolved', 'Résolus'],
                    ['dismissed', 'Rejetés'],
                    ['trashed', 'Corbeille'],
                  ] as [ReportFilterStatus, string][]
                ).map(([value, label]) => (
                  <button
                    key={value || 'all'}
                    role="tab"
                    aria-selected={filters.status === value}
                    className={`tab-btn ${filters.status === value ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedIds([]);
                      setFilters((prev) => ({ ...prev, status: value, page: 1 }));
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-pressed={filters.disputed}
                className={`tab-btn ${filters.disputed ? 'active' : ''}`}
                onClick={() =>
                  setFilters((prev) => ({ ...prev, disputed: !prev.disputed, page: 1 }))
                }
              >
                Contestés uniquement
              </button>
            </div>

            <div className="filter-bar">
              <div className="search-wrap">
                <IconSearch width={15} height={15} />
                <input
                  className="input"
                  aria-label="Rechercher un signalement"
                  placeholder="Rechercher par note, auteur, catégorie ou #ID..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>

              <select
                className="select"
                aria-label="Filtrer par catégorie"
                value={filters.category}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, category: e.target.value, page: 1 }))
                }
              >
                <option value="">Toutes catégories</option>
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>

              <select
                className="select"
                aria-label="Filtrer par gravité"
                value={filters.severity}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, severity: e.target.value, page: 1 }))
                }
              >
                <option value="">Toutes gravités</option>
                {Object.entries(SEVERITY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>

              <select
                className="select"
                aria-label="Trier les signalements"
                value={filters.sort}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, sort: e.target.value as ReportSort, page: 1 }))
                }
              >
                <option value="newest">Plus récents</option>
                <option value="oldest">Plus anciens</option>
                <option value="severity">Gravité décroissante</option>
                <option value="most_disputed">Plus contestés</option>
                <option value="most_confirmed">Plus confirmés</option>
                <option value="expiring_soon">Expire bientôt</option>
              </select>

              <button
                className="btn btn-secondary"
                onClick={() => {
                  setFilters(DEFAULT_FILTERS);
                  setSearchInput('');
                  setSelectedIds([]);
                }}
              >
                Réinitialiser
              </button>
            </div>

            {selectedIds.length > 0 && filters.status !== 'trashed' && (
              <div className="bulk-bar">
                <strong>{selectedIds.length} sélectionné{selectedIds.length > 1 ? 's' : ''}</strong>
                {confirmBulkDelete ? (
                  <div className="actions">
                    <span>Mettre ce lot dans la corbeille ?</span>
                    <button className="btn btn-sm btn-danger" onClick={() => void handleBulk('delete')}>
                      Confirmer
                    </button>
                    <button className="btn btn-sm btn-secondary" onClick={() => setConfirmBulkDelete(false)}>
                      Annuler
                    </button>
                  </div>
                ) : (
                  <div className="actions">
                    <button className="btn btn-sm btn-primary" onClick={() => void handleBulk('resolve')}>
                      Résoudre
                    </button>
                    <button className="btn btn-sm btn-secondary" onClick={() => void handleBulk('dismiss')}>
                      Rejeter
                    </button>
                    <button className="btn btn-sm btn-secondary" onClick={() => void handleBulk('reactivate')}>
                      Réactiver
                    </button>
                    <button
                      className="btn btn-sm btn-danger-outline"
                      onClick={() => setConfirmBulkDelete(true)}
                    >
                      <IconTrash width={14} height={14} />
                      Corbeille
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 34 }}>
                      <input
                        type="checkbox"
                        aria-label="Tout sélectionner"
                        checked={reports.length > 0 && selectedIds.length === reports.length}
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th>Signalement</th>
                    <th>Gravité</th>
                    <th>Auteur & Dates</th>
                    <th>Votes</th>
                    <th>Statut</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-subtle)', padding: 36 }}>
                        {loading ? 'Chargement...' : 'Aucun signalement ne correspond à ces filtres.'}
                      </td>
                    </tr>
                  ) : (
                    reports.map((report) => {
                      const statusKey = effectiveStatusKey(report);
                      const checked = selectedIds.includes(report.id);
                      const totalVotes = report.confirms_count + report.disputes_count;
                      const ratio = totalVotes > 0 ? Math.round((report.confirms_count / totalVotes) * 100) : 0;

                      return (
                        <tr
                          key={report.id}
                          tabIndex={0}
                          className={`clickable-row ${checked ? 'selected-row' : ''}`}
                          onClick={() => void openDrawer(report.id)}
                          onKeyDown={(e) => {
                            if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              void openDrawer(report.id);
                            }
                          }}
                        >
                          <td onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              aria-label={`Sélectionner #${report.id}`}
                              checked={checked}
                              onChange={() => toggleSelectOne(report.id)}
                            />
                          </td>
                          <td>
                            <div style={{ fontWeight: 700 }}>
                              <span style={{ color: 'var(--text-subtle)', marginRight: 6 }}>#{report.id}</span>
                              {CATEGORY_LABELS[report.category] ?? report.category}
                            </div>
                            {report.note && (
                              <div
                                style={{
                                  fontSize: 12,
                                  color: 'var(--text-muted)',
                                  marginTop: 2,
                                  maxWidth: 340,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {report.note}
                              </div>
                            )}
                            <div style={{ fontSize: 11, color: 'var(--text-subtle)', marginTop: 2 }}>
                              {report.latitude.toFixed(4)}, {report.longitude.toFixed(4)}
                            </div>
                          </td>
                          <td>
                            <span className={`pill pill-sev-${report.severity}`}>
                              {SEVERITY_LABELS[report.severity] ?? report.severity}
                            </span>
                          </td>
                          <td>
                            <div>{report.user?.name ?? 'Anonyme'}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', marginTop: 2 }}>
                              {new Date(report.created_at).toLocaleDateString('fr-FR')}
                              {report.expires_at && ` → ${new Date(report.expires_at).toLocaleDateString('fr-FR')}`}
                            </div>
                          </td>
                          <td>
                            <div className="vote-mini">
                              <span style={{ color: 'var(--primary)' }}>+{report.confirms_count}</span>
                              {' / '}
                              <span style={{ color: 'var(--danger)' }}>-{report.disputes_count}</span>
                            </div>
                            {totalVotes > 0 && (
                              <div className="vote-bar">
                                <span style={{ width: `${ratio}%` }} />
                              </div>
                            )}
                          </td>
                          <td>
                            <span className={`pill pill-${statusKey}`}>
                              {STATUS_LABELS[statusKey] ?? statusKey}
                            </span>
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div className="actions">
                              {filters.status === 'trashed' ? (
                                <button
                                  className="btn btn-sm btn-secondary"
                                  onClick={() => void openDrawer(report.id)}
                                >
                                  Inspecter
                                </button>
                              ) : (
                                <>
                                  {report.status !== 'resolved' && (
                                    <button
                                      className="btn btn-sm btn-primary"
                                      disabled={busyRowIds.has(report.id)}
                                      onClick={() => void handleQuickStatus(report.id, 'resolved')}
                                    >
                                      Résoudre
                                    </button>
                                  )}
                                  {report.status !== 'dismissed' &&
                                    (confirmDismissRowId === report.id ? (
                                      <>
                                        <button
                                          className="btn btn-sm btn-danger"
                                          disabled={busyRowIds.has(report.id)}
                                          onClick={() => void handleQuickStatus(report.id, 'dismissed')}
                                        >
                                          Confirmer
                                        </button>
                                        <button
                                          className="btn btn-sm btn-secondary"
                                          disabled={busyRowIds.has(report.id)}
                                          onClick={() => setConfirmDismissRowId(null)}
                                        >
                                          Annuler
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        className="btn btn-sm btn-secondary"
                                        disabled={busyRowIds.has(report.id)}
                                        onClick={() => setConfirmDismissRowId(report.id)}
                                      >
                                        Rejeter
                                      </button>
                                    ))}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="pagination">
              <span style={{ fontSize: 12.5, color: 'var(--text-subtle)' }}>
                Page {filters.page} / {lastPage} · {totalReports} résultat{totalReports > 1 ? 's' : ''}
              </span>
              <div className="actions">
                <select
                  className="select"
                  aria-label="Résultats par page"
                  style={{ width: 'auto', minHeight: 32, padding: '2px 8px', fontSize: 12 }}
                  value={filters.perPage}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, perPage: Number(e.target.value), page: 1 }))
                  }
                >
                  <option value={10}>10 / page</option>
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                </select>
                <button
                  className="btn btn-sm btn-secondary"
                  disabled={loading || filters.page <= 1}
                  onClick={() => setFilters((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
                >
                  Précédent
                </button>
                <button
                  className="btn btn-sm btn-secondary"
                  disabled={loading || filters.page >= lastPage}
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, page: Math.min(lastPage, prev.page + 1) }))
                  }
                >
                  Suivant
                </button>
              </div>
            </div>
          </section>
        )}

        {view === 'map' && (
          <section className="card">
            <div className="tabs-bar">
              <div className="tabs-row" role="tablist" aria-label="Filtrer la carte par statut">
                {(
                  [
                    ['active', 'Actifs'],
                    ['', 'Tous non supprimés'],
                    ['expired', 'Expirés'],
                    ['resolved', 'Résolus'],
                  ] as [ReportFilterStatus, string][]
                ).map(([value, label]) => (
                  <button
                    key={value || 'all-map'}
                    role="tab"
                    aria-selected={mapFilters.status === value}
                    className={`tab-btn ${mapFilters.status === value ? 'active' : ''}`}
                    onClick={() => setMapFilters((prev) => ({ ...prev, status: value }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="actions">
                <select
                  className="select"
                  aria-label="Filtrer la carte par catégorie"
                  style={{ width: 'auto', minHeight: 32, fontSize: 12 }}
                  value={mapFilters.category}
                  onChange={(e) => setMapFilters((prev) => ({ ...prev, category: e.target.value }))}
                >
                  <option value="">Toutes catégories</option>
                  {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
                <select
                  className="select"
                  aria-label="Filtrer la carte par gravité"
                  style={{ width: 'auto', minHeight: 32, fontSize: 12 }}
                  value={mapFilters.severity}
                  onChange={(e) => setMapFilters((prev) => ({ ...prev, severity: e.target.value }))}
                >
                  <option value="">Toutes gravités</option>
                  {Object.entries(SEVERITY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-pressed={mapFilters.disputed}
                  className={`tab-btn ${mapFilters.disputed ? 'active' : ''}`}
                  onClick={() => setMapFilters((prev) => ({ ...prev, disputed: !prev.disputed }))}
                >
                  Contestés
                </button>
                {(mapFilters.status !== 'active' ||
                  mapFilters.category !== '' ||
                  mapFilters.severity !== '' ||
                  mapFilters.disputed) && (
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() =>
                      setMapFilters({ status: 'active', category: '', severity: '', disputed: false })
                    }
                  >
                    Réinitialiser
                  </button>
                )}
              </div>
            </div>

            {mapData ? (
              <div className="map-layout">
                <CasablancaMap
                  data={mapData}
                  selectedId={drawerReportId}
                  onSelect={(id) => void openDrawer(id)}
                />
                <aside className="card" style={{ padding: 14 }}>
                  <div className="card-title-row" style={{ marginBottom: 10 }}>
                    <h3 className="card-title">{mapData.reports.length} repère{mapData.reports.length > 1 ? 's' : ''}</h3>
                  </div>
                  <div className="map-side-list">
                    {mapData.reports.length === 0 ? (
                      <p style={{ fontSize: 12.5, color: 'var(--text-subtle)', margin: 0 }}>
                        Aucun signalement pour ce filtre.
                      </p>
                    ) : (
                      mapData.reports.map((r) => (
                        <button
                          key={r.id}
                          className="activity-item"
                          onClick={() => void openDrawer(r.id)}
                          style={{
                            borderColor: drawerReportId === r.id ? 'var(--accent)' : undefined,
                          }}
                        >
                          <div>
                            <div className="activity-main">
                              <strong>#{r.id}</strong> · {CATEGORY_LABELS[r.category] ?? r.category}
                            </div>
                            <div className="activity-meta">
                              {SEVERITY_LABELS[r.severity] ?? r.severity} · +{r.confirms_count} / -{r.disputes_count}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </aside>
              </div>
            ) : (
              <p style={{ color: 'var(--text-subtle)', margin: 0 }}>Chargement de la carte...</p>
            )}
          </section>
        )}
      </main>

      {drawerReportId !== null && (
        <div
          className="drawer-backdrop"
          onClick={() => {
            if (!drawerBusy) closeDrawer();
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-title"
        >
          <div className="drawer" ref={drawerRef} onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-subtle)' }}>
                  SIGNALEMENT #{drawerReportId}
                </div>
                <h3 id="drawer-title" style={{ margin: '4px 0 0', fontSize: 19 }}>
                  {drawerDetail
                    ? CATEGORY_LABELS[drawerDetail.category] ?? drawerDetail.category
                    : 'Chargement...'}
                </h3>
              </div>
              <button
                ref={drawerCloseRef}
                className="btn btn-sm btn-secondary"
                disabled={drawerBusy}
                onClick={closeDrawer}
                aria-label="Fermer"
              >
                <IconClose width={16} height={16} />
              </button>
            </div>

            <div className="drawer-body">
              {drawerLoading || !drawerDetail ? (
                <p style={{ color: 'var(--text-subtle)' }}>Chargement des détails...</p>
              ) : (
                <>
                  <div className="actions">
                    <span className={`pill pill-sev-${drawerDetail.severity}`}>
                      Gravité : {SEVERITY_LABELS[drawerDetail.severity] ?? drawerDetail.severity}
                    </span>
                    <span className={`pill pill-${effectiveStatusKey(drawerDetail)}`}>
                      {STATUS_LABELS[effectiveStatusKey(drawerDetail)]}
                    </span>
                  </div>

                  {drawerDetail.note && (
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>{drawerDetail.note}</p>
                  )}

                  <dl className="detail-kv">
                    <dt>Auteur</dt>
                    <dd>
                      {drawerDetail.user?.name ?? 'Anonyme'}
                      {drawerDetail.user?.email ? ` (${drawerDetail.user.email})` : ''}
                    </dd>
                    <dt>Votes</dt>
                    <dd>
                      <span style={{ color: 'var(--primary)' }}>+{drawerDetail.confirms_count}</span>
                      {' / '}
                      <span style={{ color: 'var(--danger)' }}>-{drawerDetail.disputes_count}</span>
                    </dd>
                    <dt>Créé le</dt>
                    <dd>{formatDateTime(drawerDetail.created_at)}</dd>
                    <dt>Expiration</dt>
                    <dd>{formatDateTime(drawerDetail.expires_at)}</dd>
                    <dt>Coordonnées</dt>
                    <dd>
                      {drawerDetail.latitude.toFixed(5)}, {drawerDetail.longitude.toFixed(5)}{' '}
                      <a
                        className="osm-link"
                        href={osmUrl(drawerDetail.latitude, drawerDetail.longitude)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        OSM <IconExternal width={12} height={12} />
                      </a>
                    </dd>
                  </dl>

                  {drawerDetail.deleted_at ? (
                    <div className="drawer-section">
                      <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0 }}>
                        Ce signalement est dans la corbeille depuis le {formatDateTime(drawerDetail.deleted_at)}.
                      </p>
                      <button
                        className="btn btn-primary"
                        disabled={drawerBusy}
                        onClick={() => void handleDrawerRestore()}
                      >
                        <IconRestore width={15} height={15} />
                        Restaurer le signalement
                      </button>
                    </div>
                  ) : (
                    <div className="drawer-section">
                      <h4>Actions de modération</h4>

                      <label className="label" htmlFor="mod-note" style={{ marginTop: 0 }}>
                        Note interne (facultative)
                      </label>
                      <textarea
                        id="mod-note"
                        className="textarea"
                        placeholder="Ex. vérifié sur place, doublon, résolu par la voirie..."
                        value={drawerNote}
                        onChange={(e) => setDrawerNote(e.target.value)}
                      />

                      <div className="actions" style={{ marginTop: 12 }}>
                        {drawerDetail.status !== 'resolved' && (
                          <button
                            className="btn btn-sm btn-primary"
                            disabled={drawerBusy}
                            onClick={() => void handleDrawerUpdate({ status: 'resolved' }, 'Signalement marqué résolu.')}
                          >
                            Résoudre
                          </button>
                        )}
                        {drawerDetail.status !== 'dismissed' && (
                          <button
                            className="btn btn-sm btn-danger"
                            disabled={drawerBusy}
                            onClick={() => void handleDrawerUpdate({ status: 'dismissed' }, 'Signalement rejeté.')}
                          >
                            Rejeter
                          </button>
                        )}
                        {drawerDetail.status !== 'active' && (
                          <button
                            className="btn btn-sm btn-secondary"
                            disabled={drawerBusy}
                            onClick={() =>
                              void handleDrawerUpdate(
                                drawerDetail.is_expired
                                  ? { status: 'active', extend_days: 14 }
                                  : { status: 'active' },
                                drawerDetail.is_expired
                                  ? 'Signalement réactivé (+14 jours).'
                                  : 'Signalement réactivé.'
                              )
                            }
                          >
                            Réactiver
                          </button>
                        )}
                        {drawerDetail.status === 'active' && drawerDetail.is_expired && (
                          <button
                            className="btn btn-sm btn-secondary"
                            disabled={drawerBusy}
                            onClick={() =>
                              void handleDrawerUpdate(
                                { extend_days: 14 },
                                'Signalement réactivé (+14 jours).'
                              )
                            }
                          >
                            Réactiver (+14 j)
                          </button>
                        )}
                      </div>

                      <h4 style={{ marginTop: 16 }}>Reclassifier la gravité</h4>
                      <div className="actions">
                        {(['low', 'medium', 'high'] as ReportSeverity[]).map((sev) => (
                          <button
                            key={sev}
                            className={`btn btn-sm ${drawerDetail.severity === sev ? 'btn-primary' : 'btn-secondary'}`}
                            disabled={drawerBusy || drawerDetail.severity === sev}
                            onClick={() =>
                              void handleDrawerUpdate(
                                { severity: sev },
                                `Gravité modifiée : ${SEVERITY_LABELS[sev]}.`
                              )
                            }
                          >
                            {SEVERITY_LABELS[sev]}
                          </button>
                        ))}
                      </div>

                      <h4 style={{ marginTop: 16 }}>Prolonger la validité</h4>
                      <div className="actions">
                        <button
                          className="btn btn-sm btn-secondary"
                          disabled={drawerBusy}
                          onClick={() => void handleDrawerUpdate({ extend_days: 14 }, 'Validité prolongée de 14 jours.')}
                        >
                          +14 jours
                        </button>
                        <button
                          className="btn btn-sm btn-secondary"
                          disabled={drawerBusy}
                          onClick={() => void handleDrawerUpdate({ extend_days: 30 }, 'Validité prolongée de 30 jours.')}
                        >
                          +30 jours
                        </button>
                      </div>

                      <div style={{ marginTop: 18 }}>
                        {confirmTrash ? (
                          <div className="confirm-box">
                            <span>Déplacer ce signalement dans la corbeille ? (Restaurable ensuite.)</span>
                            <div className="actions">
                              <button
                                className="btn btn-sm btn-danger"
                                disabled={drawerBusy}
                                onClick={() => void handleDrawerTrash()}
                              >
                                Confirmer la suppression
                              </button>
                              <button
                                className="btn btn-sm btn-secondary"
                                onClick={() => setConfirmTrash(false)}
                              >
                                Annuler
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            className="btn btn-sm btn-danger-outline"
                            disabled={drawerBusy}
                            onClick={() => setConfirmTrash(true)}
                          >
                            <IconTrash width={14} height={14} />
                            Mettre en corbeille
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="drawer-section">
                    <h4>Historique de modération ({drawerDetail.moderation_logs.length})</h4>
                    {drawerDetail.moderation_logs.length === 0 ? (
                      <p style={{ fontSize: 12.5, color: 'var(--text-subtle)', margin: 0 }}>
                        Aucune modification enregistrée.
                      </p>
                    ) : (
                      <div className="timeline">
                        {drawerDetail.moderation_logs.map((log) => (
                          <div className="timeline-item" key={log.id}>
                            <div>
                              <strong>{ACTION_LABELS[log.action] ?? log.action}</strong>
                              {log.from_value || log.to_value
                                ? ` : ${formatValueLabel(log.action, log.from_value)} → ${formatValueLabel(log.action, log.to_value)}`
                                : ''}
                            </div>
                            {log.note && (
                              <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>{log.note}</div>
                            )}
                            <div className="timeline-meta">
                              {log.admin?.name ?? 'Admin'} · {formatDateTime(log.created_at)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.kind === 'error' ? 'error' : ''}`} role="status" aria-live="polite">
          {toast.kind === 'ok' && <IconCheck width={16} height={16} />}
          {toast.message}
        </div>
      )}
    </div>
  );
}