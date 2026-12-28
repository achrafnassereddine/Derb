import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { adminApi, clearToken, getToken, setToken } from './api';
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  type AdminReport,
  type AdminStats,
  type ReportStatus,
} from './types';

export function App() {
  const [authenticated, setAuthenticated] = useState(Boolean(getToken()));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [filter, setFilter] = useState<ReportStatus | ''>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (statusFilter: ReportStatus | '' = filter) => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, reportsRes] = await Promise.all([
        adminApi.stats(),
        adminApi.reports(statusFilter),
      ]);
      setStats(statsRes);
      setReports(reportsRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    if (authenticated) {
      void loadData(filter);
    }
  }, [authenticated, filter, loadData]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.login(email, password);
      setToken(res.token);
      setPassword('');
      setAuthenticated(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connexion impossible.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await adminApi.logout();
    } catch {
      // Ignore network errors on logout.
    } finally {
      clearToken();
      setAuthenticated(false);
      setStats(null);
      setReports([]);
    }
  };

  const handleModerate = async (id: number, status: ReportStatus) => {
    setError(null);
    try {
      await adminApi.moderate(id, status);
      await loadData(filter);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Modération impossible.');
    }
  };

  if (!authenticated) {
    return (
      <div className="auth-wrap">
        <form className="card auth-card" onSubmit={(e) => void handleLogin(e)}>
          <div className="brand" style={{ marginBottom: 20 }}>
            <div className="monogram">D</div>
            <div>
              <h1>DERB</h1>
              <p>Administration et modération</p>
            </div>
          </div>

          {error && <div className="error-box" role="alert">{error}</div>}

          <label className="label" htmlFor="email">Adresse e-mail administrateur</label>
          <input
            id="email"
            className="input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@derb.local"
          />

          <label className="label" htmlFor="password">Mot de passe</label>
          <input
            id="password"
            className="input"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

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

  return (
    <main className="page">
      <header className="topbar">
        <div className="brand">
          <div className="monogram">D</div>
          <div>
            <h1>DERB</h1>
            <p>Modération des signalements · Casablanca</p>
          </div>
        </div>

        <div className="actions">
          <button className="btn btn-secondary" onClick={() => void loadData(filter)} disabled={loading}>
            Actualiser
          </button>
          <button className="btn btn-secondary" onClick={() => void handleLogout()}>
            Déconnexion
          </button>
        </div>
      </header>

      {error && <div className="error-box" role="alert">{error}</div>}

      {stats && (
        <>
          <section className="stats-grid" aria-label="Statistiques">
            <div className="card">
              <div className="stat-value">{stats.totals.active_reports}</div>
              <div className="stat-label">Signalements actifs</div>
            </div>
            <div className="card">
              <div className="stat-value">{stats.totals.resolved_reports}</div>
              <div className="stat-label">Résolus</div>
            </div>
            <div className="card">
              <div className="stat-value">{stats.totals.dismissed_reports}</div>
              <div className="stat-label">Rejetés</div>
            </div>
            <div className="card">
              <div className="stat-value">{stats.totals.votes}</div>
              <div className="stat-label">Votes enregistrés</div>
            </div>
            <div className="card">
              <div className="stat-value">{stats.totals.users}</div>
              <div className="stat-label">Utilisateurs</div>
            </div>
          </section>

          <section className="card" style={{ marginBottom: 22 }}>
            <h2 style={{ margin: '0 0 16px', fontSize: 16 }}>Répartition par catégorie</h2>
            {stats.by_category.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', margin: 0 }}>Aucune donnée disponible.</p>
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
          </section>
        </>
      )}

      <section className="card">
        <div className="topbar" style={{ marginBottom: 16 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Signalements</h2>
          <div className="actions">
            {(['', 'active', 'resolved', 'dismissed'] as const).map((status) => (
              <button
                key={status || 'all'}
                className={`btn btn-sm ${filter === status ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilter(status)}
              >
                {status === '' ? 'Tous' : STATUS_LABELS[status]}
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Catégorie</th>
                <th>Gravité</th>
                <th>Auteur</th>
                <th>Votes</th>
                <th>Statut</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {reports.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 28 }}>
                    {loading ? 'Chargement...' : 'Aucun signalement.'}
                  </td>
                </tr>
              ) : (
                reports.map((report) => (
                  <tr key={report.id}>
                    <td>
                      <strong>{CATEGORY_LABELS[report.category] ?? report.category}</strong>
                      {report.note && (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                          {report.note}
                        </div>
                      )}
                    </td>
                    <td>{report.severity}</td>
                    <td>{report.user?.name ?? 'Anonyme'}</td>
                    <td>+{report.confirms_count} / -{report.disputes_count}</td>
                    <td>
                      <span className={`pill pill-${report.status}`}>
                        {STATUS_LABELS[report.status]}
                      </span>
                    </td>
                    <td>
                      <div className="actions">
                        {report.status !== 'resolved' && (
                          <button
                            className="btn btn-sm btn-primary"
                            onClick={() => void handleModerate(report.id, 'resolved')}
                          >
                            Résoudre
                          </button>
                        )}
                        {report.status !== 'dismissed' && (
                          <button
                            className="btn btn-sm btn-danger"
                            onClick={() => void handleModerate(report.id, 'dismissed')}
                          >
                            Rejeter
                          </button>
                        )}
                        {report.status !== 'active' && (
                          <button
                            className="btn btn-sm btn-secondary"
                            onClick={() => void handleModerate(report.id, 'active')}
                          >
                            Réactiver
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
