# DERB — Demo Runbook & Pre-Launch Checklist

## 1. Local Startup (Windows PowerShell)

### Terminal 1 — Laravel API
```powershell
cd api
# Before seeding if config was ever cached:
php artisan config:clear
php artisan migrate:fresh --seed
php artisan serve --host=0.0.0.0 --port=8000
```

Set `DEMO_PASSWORD`, `REVIEW_PASSWORD`, and `ADMIN_PASSWORD` in `api/.env` before seeding so seeded accounts (`demo@derb.local`, `reviewer@derb.local`, `admin@derb.local`) have known local passwords. Never commit `.env` files.

### Terminal 2 — Admin Dashboard
```powershell
cd admin
npm run dev
```

Open `http://localhost:5173` and sign in with `admin@derb.local` and your `ADMIN_PASSWORD`.

### Terminal 3 — Mobile App (Expo Go)
Verify `mobile/.env` sets `EXPO_PUBLIC_API_URL=http://<PC_WIFI_IPV4>:8000`, then:
```powershell
cd mobile
npx expo start --clear
```

If your phone cannot reach port `8000`, allow inbound TCP on Private networks only:
```powershell
New-NetFirewallRule -DisplayName "DERB API 8000" -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow -Profile Private
```

---

## 2. Live Demo Walkthrough (5 min)

1. **Onboarding & Language Switch (Mobile):** Switch between FR / EN / AR (RTL check) and review the CNDP Law 09-08 notice.
2. **Registration & Consent:** Show the unchecked-by-default consent checkbox (ticking reveals the white checkmark) or log in with `demo@derb.local`.
3. **Hazard Map & Walkability Score:** Show pins, category filters, light/dark mode, and separate **Score** vs. **Confidence** readout (`Estimation basée sur les données disponibles`).
4. **Create Report & Vote:** Drop a pin on the map, submit a hazard, then switch to `reviewer@derb.local` to confirm/dispute and toggle votes (cannot vote on own report).
5. **Demo Corridor Routing:** Compare **Plus rapide** vs. **Plus confortable** between two Casablanca nodes (*Données de démonstration*).
6. **Admin Operations Dashboard:**
   - **Aperçu:** 14-day trend, status/category/severity breakdowns, recent activity.
   - **File de modération:** Filter active/expired/disputed, search by author/note/`#ID`, test bulk action, export CSV.
   - **Carte:** Inspect pins on the Casablanca corridor overlay, open the slide-over drawer, reclassify severity, extend expiry, add internal note, verify the audit timeline, and test trash + restore.

---

## 3. Pre-Production Hardening Checklist

- [ ] Set `APP_ENV=production`, `APP_DEBUG=false`, and serve API/Admin over **HTTPS**.
- [ ] Publish `config/cors.php` and restrict `allowed_origins` to the production admin domain (do not leave `*`).
- [ ] Publish `config/sanctum.php` and set a finite token `expiration` (e.g., 30 days) instead of `null`.
- [ ] Move `DEMO_PASSWORD` / `REVIEW_PASSWORD` / `ADMIN_PASSWORD` lookups in `DatabaseSeeder` behind `config()` so `config:cache` works safely, and disable demo seeding in production.
- [ ] Configure `trustProxies` in `api/bootstrap/app.php` if deploying behind a reverse proxy or tunnel (e.g., Nginx / ngrok) so rate limiting keys on client IPs.
- [ ] Deploy on PostgreSQL + PostGIS (confirm CI passes on `pgsql`) and configure scheduled cleanup/backups.
- [ ] Complete formal CNDP Law 09-08 legal review (including whether reporter names should be masked on public unauthenticated endpoints).
- [ ] Track `admin/tsconfig.json` in git (remove `/tsconfig.json` from `admin/.gitignore` if untracked).
- [ ] Audit/remove leftover local files (`mobile/Derb/`, `mobile/.claude/settings.json`, `mobile/AGENTS.md`) and refresh `README.md`.
