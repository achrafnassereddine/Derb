# DERB

> *"La ville, à hauteur de piéton."* — A pedestrian hazard-reporting and route-comparison app piloted in Casablanca.

DERB lets pedestrians report sidewalk hazards, verify reports from the community, check a walkability score paired with a separate **confidence** indicator, and compare fastest vs. most comfortable routes on a seeded Casablanca demo graph.

## Architecture

```mermaid
flowchart LR
  Mobile["Mobile App (Expo SDK 58 / React Native)"] -->|Sanctum Bearer API| API["Laravel 12 API"]
  Admin["Admin Dashboard (React + Vite + TS)"] -->|Sanctum Admin API| API
  API --> DB[("PostgreSQL + PostGIS / SQLite local")]
  API --> Score["WalkabilityService (Score + Confidence)"]
  API --> Routing["DemoRoutingService (Dijkstra)"]
```

## Features (v1)

- **Authentication**: register (explicit consent unchecked by default), login, logout, and account deletion that anonymizes reports. Tokens are stored in `expo-secure-store`.
- **Hazard Map**: 7 categories (`broken_sidewalk`, `blocked_sidewalk`, `parked_car`, `construction`, `no_ramp`, `poor_lighting`, `unsafe_crossing`) with category filters, light & dark mode, foreground-only location, and offline/empty/error states.
- **Reporting**: category, severity (`low`, `medium`, `high`), optional note (500 chars max), and automatic expiration (14 days temporary / 30 days structural).
- **Community Votes**: confirm or dispute reports, one vote per user, toggle/switch support, never on your own report.
- **Walkability Score & Confidence**: separate `0–100` score and `0–100%` confidence. Missing data lowers confidence and never counts as good.
- **Demo Routing (Dijkstra)**: compares **Plus rapide** and **Plus confortable** (avoids active hazards) on a seeded 10-node Casablanca graph labeled **"Données de démonstration"**.
- **Admin Dashboard**: statistics, category breakdown, and report moderation (`active`, `resolved`, `dismissed`) protected by `is_admin`.

## Repository Structure

```text
api/                 Laravel 12 REST API + Sanctum + tests
mobile/              Expo SDK 58 + expo-router TypeScript mobile app
admin/               React + Vite + TypeScript moderation dashboard
docs/                Project documentation
.github/workflows/   GitHub Actions CI (PostGIS + typecheck + build)
```

## Windows 10 Setup (PowerShell, no Docker/WSL)

### 1. API (`api/`)

```powershell
cd api
composer install
Copy-Item .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan serve --host=0.0.0.0 --port=8000
```

> Local preview supports SQLite out of the box. For PostgreSQL + PostGIS, install PostGIS via Stack Builder, create databases `derb` and `derb_test`, and set `DB_CONNECTION=pgsql` in `api/.env`.

### 2. Mobile (`mobile/` — Expo Go on iPhone)

Find your PC's Wi-Fi IPv4 with `ipconfig`, set `EXPO_PUBLIC_API_URL=http://<YOUR_IP>:8000` in `mobile/.env`, then:

```powershell
cd mobile
npm install
npx expo start --clear
```

If Windows Firewall blocks your iPhone, allow inbound TCP port `8000` on **Private** networks only:

```powershell
New-NetFirewallRule -DisplayName "DERB API 8000" -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow -Profile Private
```

### 3. Admin (`admin/`)

```powershell
cd admin
npm install
npm run dev
```

Default seeded local admin account (local dev only — change before production): `admin@derb.local` / password set with `ADMIN_PASSWORD` in `api/.env`.

## Tests & Checks

```powershell
# API (PHPUnit)
cd api; php artisan test

# Mobile (TypeScript)
cd mobile; npm run typecheck

# Admin (TypeScript + Vite build)
cd admin; npm run build
```

## Key Decisions

- **Expo Go compatible stack**: avoids custom native modules so anyone can test on an iPhone without a development build.
- **Separate score & confidence**: prevents empty areas with zero reports from falsely displaying as "100 / safe". Routes are never labeled "safe" and always show *"Estimation basée sur les données disponibles"*.
- **Driver-aware spatial queries**: uses PostGIS `ST_DWithin` on PostgreSQL (production/CI) and a bounding-box fallback on SQLite for fast local development.
- **Privacy by design**: foreground-only location, no movement history, Sanctum tokens in SecureStore, and anonymized reports on account deletion.

## Licensing & Market Readiness

This project is released under the **MIT License**, making it freely usable, modifiable, and distributable for public procurement (marche) initiatives in Morocco and beyond.

### CNDP Law 09-08 Compliance
- DERB operates under Moroccan Data Protection Law (Law 09-08, CNDP)
- User consent is obtained before data processing for report publishing
- Privacy policy included in onboarding flow
- Data minimization: only essential data collected (name, email, location for reports)
- Signalements expire automatically to reflect real-time street conditions

### Public Procurement (Marché) Checklist
- [x] **CNDP Law 09-08 reference** included in UI and documentation
- [x] **Multilingual support** (FR/EN/AR) with Arabic RTL layout
- [x] **Accessibility features**: WCAG contrast, 44pt minimum touch targets, VoiceOver labels
- [x] **Rate limiting** already in place (throttle middleware on all public endpoints)
- [x] **Data privacy consent flow** during registration
- [x] **Production-ready API documentation** in README
- [x] **MIT License** enables commercial use without restrictions
- [ ] Final legal review by CNDP consultants before real-user launch
- [ ] PostgreSQL+PostGIS production deployment (conditional, SQLite is working default)
- [ ] Hosting infrastructure setup (Herd + Ngrok or similar for demo)
- [ ] User acceptance testing with CNDP stakeholders

### Accessibility
- Color contrast: All text meets minimum 4.5:1 contrast ratio
- Touch targets: Minimum 44pt × 44pt interactive elements
- VoiceOver labels: All interactive elements have accessibility labels
- Font scaling: Text respects system font size settings (`allowFontScaling`)
- No emojis in French UI text (per user requirement)
- Arabic RTL layout automatically handled via `isRTL` flag

---

## Limitations & Legal Note

- Routing runs on a small seeded **demo graph** of Casablanca (*"Données de démonstration"*).
- Moroccan **Law 09-08 (CNDP)** compliance requires formal legal review before onboarding real users.

## Roadmap (Not Built Yet)

- Photo attachments with moderation
- Live real-time map updates
- Real OpenStreetMap street-graph routing
- B2B accessibility analytics

**Arabic (RTL) localization** is already implemented in v0.1.1 with full `fr`/`en`/`ar` translation bundles and RTL layout support via the `isRTL` flag in the Language Context.