# TraceGH

Ghana-focused phone intelligence, digital safety and consent-based location sharing **proof of concept**.

> A phone number is never used to locate or identify a person. There is no covert tracking,
> subscriber lookup or real telecom positioning. Location sharing is consent-based only.
> See `IMPLEMENTATION.md` §1 for product boundaries.

Project contracts: [AGENTS.md](AGENTS.md), [IMPLEMENTATION.md](IMPLEMENTATION.md),
[DESIGN.md](DESIGN.md), [PROGRESS.md](PROGRESS.md). Work proceeds phase by phase with explicit
approval; current status is in PROGRESS.md.

## Repository layout

```text
apps/web               Next.js App Router web client (PWA features in later phases)
apps/api               NestJS REST API under /v1 (Socket.IO added in the sharing phase)
packages/types         Shared DTO contracts (types only)
packages/validators    Shared pure Zod validators
packages/constants     Versioned metadata and proposed defaults
packages/config        Shared TypeScript and ESLint configuration
infrastructure/docker  Local PostgreSQL (Docker Compose)
docs/design            Approved design exports (Phase 4)
```

## Prerequisites

- Node.js 24 (`.nvmrc`)
- pnpm 12.21+ (`corepack enable` or install pnpm; version pinned in `package.json#packageManager`)
- PostgreSQL 18: Docker (recommended) **or** any local PostgreSQL instance

## Setup

```bash
pnpm install --frozen-lockfile

# Environment (copy examples; replace placeholder values locally, never commit .env files)
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
cp infrastructure/docker/.env.example infrastructure/docker/.env
```

In `apps/api/.env`, set `DATABASE_URL`, and generate `JWT_SECRET` and `REFRESH_SECRET`
(two different values, at least 32 characters each):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### Database

With Docker:

```bash
pnpm db:up     # starts postgres:18.7-alpine on 127.0.0.1:5432 and waits for its health check
pnpm db:down
```

Without Docker, point `DATABASE_URL` in `apps/api/.env` at any PostgreSQL 18 database you
control. A disposable cluster can be created with the PostgreSQL binaries, for example:

```bash
initdb -D ./.pgdata -U tracegh -A scram-sha-256 --pwprompt
pg_ctl -D ./.pgdata -o "-p 55432 -c listen_addresses=127.0.0.1" -l ./.pgdata/pg.log start
createdb -h 127.0.0.1 -p 55432 -U tracegh tracegh
# DATABASE_URL=postgresql://tracegh:<password>@127.0.0.1:55432/tracegh
```

(`.pgdata/` is git-ignored.)

Apply migrations and (optionally) create synthetic demo accounts:

```bash
pnpm db:migrate                               # prisma migrate deploy (non-destructive)
SEED_USER_PASSWORD='<12+ chars>' pnpm db:seed  # admin/moderator/ama/kofi @tracegh.test
```

The seed refuses to run in production, has no default password and does not create
number-allocation data. Import the verified NCA allocation dataset separately:

```bash
pnpm --filter @tracegh/api db:import-allocations   # idempotent; see Number intelligence
```
Schema changes during development: `pnpm --filter @tracegh/api db:migrate:dev`.

## Scripts (repo root)

| Command | Purpose |
|---|---|
| `pnpm dev` | Build shared packages, then run API (`:4000`, watch) and web (`:3000`) |
| `pnpm build` | Build packages and both apps |
| `pnpm lint` | ESLint (strict type-aware rules, Next/React/a11y rules for web) |
| `pnpm format` / `pnpm format:check` | Prettier |
| `pnpm typecheck` | `tsc --noEmit` for every workspace |
| `pnpm test` | Unit and e2e tests (Vitest); no database required |
| `pnpm test:integration` | API integration tests against PostgreSQL. `DATABASE_URL` must name a server where the user may `CREATE DATABASE`; each run creates, migrates and drops a temporary `tracegh_it_*` database |
| `pnpm db:migrate` / `pnpm db:seed` | Apply migrations / seed synthetic demo accounts |
| `pnpm db:up` / `pnpm db:down` | Local Docker PostgreSQL |
| `pnpm release:up` / `pnpm release:down` / `pnpm release:logs` | Whole app on Docker (local release; see [docs/release.md](docs/release.md)) |

Shared packages compile to `dist/`; root scripts build them first automatically.

## Health endpoints

| Endpoint | Meaning |
|---|---|
| `GET http://localhost:4000/v1/health` | API liveness: `{"data":{"status":"ok"}}` |
| `GET http://localhost:4000/v1/ready` | API readiness: 200 when PostgreSQL is reachable, otherwise 503 `NOT_READY` |
| `GET http://localhost:3000/health` | Web liveness |
| `GET http://localhost:3000/api/v1/health` | Same-origin proxy from web to API |
| `http://localhost:4000/docs` | Swagger UI (`/docs-json` for OpenAPI JSON; `SWAGGER_ENABLED=false` disables) |

API conventions: success `{ data, meta? }`; errors `{ code, message, requestId, details? }`.
Every response carries `x-request-id`.

## Authentication (Phase 2)

- Email/password (Argon2id) and Google sign-in (authorization code + state + nonce + PKCE).
- HttpOnly cookies: short-lived access JWT (`tgh_at`, SameSite=Lax) and rotating opaque refresh
  token (`tgh_rt`, SameSite=Strict). Reusing a rotated refresh token revokes that sign-in.
  With `COOKIE_SECURE` (default in production) cookies use the `__Host-` prefix.
- CSRF: call `GET /v1/auth/csrf`, then send the token as `x-csrf-token` on every
  POST/PATCH/DELETE (including login and register). The token rotates at sign-in.
- Roles (`USER`, `MODERATOR`, `ADMIN`) are read from the database on every request.
- Privacy: `GET /v1/me`, `GET|DELETE /v1/me/sessions[/:id]`, `POST /v1/me/export`,
  `DELETE /v1/me` (export/delete require the password, or a recent sign-in for Google-only
  accounts; delete also requires the phrase `DELETE MY ACCOUNT`).

### Google OAuth setup (owner-supplied credentials)

1. Google Cloud Console → APIs & Services → Credentials → OAuth client ID (Web application).
2. Authorised redirect URI: `http://localhost:4000/v1/auth/google/callback` (and the deployed
   API URL later).
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_CALLBACK_URL` in `apps/api/.env`.
   Without them `GET /v1/auth/google` returns 503 `OAUTH_NOT_CONFIGURED`.
4. After sign-in the API redirects to `APP_ORIGIN/?auth=success` or
   `?auth=error&reason=<code>`. A Google account whose email matches an existing account is
   refused (`account_exists`); accounts are never linked by email alone.

## Number intelligence (Phase 3)

All routes need a signed-in session; mutations need the CSRF header.

| Route | Purpose |
|---|---|
| `POST /v1/numbers/lookup` | One Ghana number per request: format checks, original range allocation, moderated report signal |
| `GET /v1/numbers/providers` | Allocation metadata (provider, prefixes, source URL, dataset version) |
| `GET /v1/lookups` / `DELETE /v1/lookups` | Your own opt-in history (masked numbers, 7 days) / clear it |

- **Input:** local (`024 XXX XXXX`), `+233`, `233` and `00233` forms normalise to the same
  E.164 number. Non-Ghana numbers, letters, extensions and national numbers that are not
  exactly 9 digits return 400 `INVALID_PHONE_NUMBER` with `details.reason`.
- **Allocation data:** `apps/api/prisma/allocations/nca-numbering-plan-2021-11.json`,
  transcribed from the NCA's published numbering plan (source URL and SHA-256 in the file).
  Only mobile codes the source assigns to a named operator are included; anything else
  returns allocation `UNKNOWN`. Fixed-line area codes are excluded on purpose (no location
  inference). Operator names are as published and may have changed since.
- **Never returned:** current carrier (always `null`; numbers can be ported), subscriber
  identity, activity or location. The carrier seam (`CURRENT_CARRIER_PROVIDER`) has only a
  disabled implementation and no switch to enable another.
- **Report signal:** counts APPROVED fraud reports only, as neutral labels. Needs
  `NUMBER_HMAC_KEY`; without it the label is `UNAVAILABLE`.
- **Limits:** `LOOKUP_RATE_LIMIT_PER_MINUTE` (default 10) and `LOOKUP_RATE_LIMIT_PER_DAY`
  (default 100) per account, malformed attempts included, plus the global per-IP limit.
  There is no bulk lookup or export.
- **New datasets:** add a JSON file in the same format (each file is a full snapshot) and run
  `pnpm --filter @tracegh/api db:import-allocations <path>`. Earlier allocations close
  where the new snapshot starts.

## Mapping (Phase 5)

- **Map library:** MapLibre GL JS 6, loaded only in the browser. Screens use the map adapter in
  `apps/web/src/lib/map/adapter.ts`, never MapLibre directly.
- **Tiles:** the OpenFreeMap public instance (OpenStreetMap data): free, no API key, no cookies,
  commercial use allowed, attribution required. Terms checked 2026-12-12. Styles can be overridden
  with `NEXT_PUBLIC_MAP_STYLE_URL_DARK` and `NEXT_PUBLIC_MAP_STYLE_URL_LIGHT` (see
  `apps/web/.env.example`).
- **Region outlines:** geoBoundaries Ghana ADM1, 16 regions, served from the app itself. Provenance,
  licence and rebuild steps: [docs/data/ghana-regions.md](docs/data/ghana-regions.md).
- **Fallback:** if the tile service can't be reached (style fails or tiles keep failing), the map
  switches to region outlines only and offers Retry.
- **Search:** public places only (the 16 regions and their capitals), matched in the browser.
  Nothing is sent to a geocoding service.
- **Layers:** Regions and Roads can be toggled; Satellite and Terrain stay disabled because no free
  licensed imagery is configured.
- **Privacy:** the map never requests the device location, and tile requests carry only tile
  coordinates. Browser tests stub the tile service, so they make no external requests.

## Location sharing (Phase 6)

Sharing is consent-based and only works while TraceGH is open in the browser. There is no
background tracking.

1. **Enroll a device:** `POST /v1/devices` returns a single-use code (10 minutes). Redeeming it
   with `POST /v1/devices/:id/enroll` (or `POST /v1/devices/enroll` on the new device) while
   signed in to the same account sets an HttpOnly device credential cookie. No phone number,
   IMEI or hardware identifier is stored.
2. **Invite a viewer:** `POST /v1/sessions` with an enrolled device, the viewer's email, a duration
   (15 min, 1 h, 4 h or 8 h) and optional history. The response is the same whether or not an
   account uses that email. Sharing requires a verified email.
3. **Two consents:** the owner calls `POST /v1/sessions/:id/grant` and the viewer
   `POST /v1/sessions/:id/accept` (each with an explicit `true` confirmation). Only then is the
   session ACTIVE. Invitations expire after 15 minutes.
4. **Points:** the enrolled device sends `POST /v1/sessions/:id/points` (idempotent by
   `clientEventId`). Stale (older than 2 minutes), future-dated and imprecise fixes are rejected.
   Without history only the latest point is kept; with history the trail is kept for
   `RETENTION_HOURS` (default 168 = 7 days).
5. **Live stream:** Socket.IO namespace `/sharing` at path `/socket.io` (proxied by the web app).
   The handshake uses the sign-in cookie and must come from `APP_ORIGIN`; each
   `session:subscribe` is authorised, and every emit re-checks access.
6. **Ending:** owner stop, viewer decline or leave, device revocation and expiry all end the
   session at once, delete live-only coordinates and send `session:ended`. A cleanup sweep runs
   every `SHARING_CLEANUP_INTERVAL_SECONDS` (default 60); expiry is also checked on every access.

Only the owner and the accepted viewer can read a session. Other accounts, including admins,
get 404. The browser helpers are in `apps/web/src/lib/sharing/`. They use `watchPosition` with
a 10-second upload throttle and stop on permission denial, session end or `stop()`. The
screens are `/live`, `/live/share`, `/invitations/:id` and `/history`.

## Device recovery (Phase 7)

Recovery only covers your own enrolled devices and what they sent while TraceGH was open and
sharing. TraceGH can't locate, lock or erase a device, and recovery never takes a phone number.

- **Your devices:** `GET /v1/devices` lists them with a coarse platform label (such as
  "Chrome on Android", derived once at enrollment; the raw user agent is never stored), last
  seen, open sessions and accepted viewers. `PATCH /v1/devices/:id` renames a device (names
  can't contain a phone number). `DELETE /v1/devices/:id` revokes it: its credential stops
  working and its sessions end at once.
- **Last seen:** the web app calls `POST /v1/devices/current/seen` when it opens on an enrolled
  device (refreshed at most once a minute). Point uploads also update it.
- **Last recorded point:** `GET /v1/devices/:id/recovery` returns `AVAILABLE` (a retained point,
  with when it will be deleted), `NONE` (nothing was kept: never shared, or live-only) or
  `EXPIRED` (the last kept point passed `RETENTION_HOURS`). It is never a live position.
- **Incidents:** `POST /v1/lost-devices`, `GET /v1/lost-devices`, `GET /v1/lost-devices/:id` and
  `PATCH /v1/lost-devices/:id` (notes, resolve, reopen). One open incident per device; notes are
  private and never logged.
- **Safe export:** `POST /v1/lost-devices/:id/export` returns the device name, timeline and notes.
  The last location is added only with `includeLocation: true` and only while it is retained.
  Each export is audited (identifiers only).

Other accounts, including admins, get 404 for devices and incidents that aren't theirs.

## Fraud intelligence (Phase 8)

Reports are allegations from users, not proof. They count only after a moderator approves
them, and nobody else ever sees who sent a report or what it says.

- **Scam check:** `POST /v1/reports/check` returns a neutral label (no reports / limited /
  multiple moderated reports), the month of the latest approval, whether a dispute is under
  review, and categories as most/some/few (only with 3+ reports). Exact counts are never
  returned. It shares the per-account lookup limits.
- **What counts:** approved in the last 12 months, one report per reporter, not set aside by an
  upheld dispute. Pending, not-approved and withdrawn reports never count. The number lookup's
  `reportSummary` uses the same rule.
- **Reporting:** `POST /v1/reports` needs a verified email and a confirmation. Phone numbers in
  the text are replaced with `[number removed]` before storage. One pending report per number,
  5 reports a day. Raw numbers are never stored (HMAC key plus a masked form only).
- **Your reports:** `GET /v1/reports/mine`, `GET /v1/reports/:id`, `PATCH /v1/reports/:id`
  (correct while pending), `POST /v1/reports/:id/withdraw` (any stage; the text is deleted) and
  `POST /v1/reports/:id/review-request` (once, for a not-approved report, within 30 days).
  Not-approved text is deleted 30 days after review.
- **Disputes:** `POST /v1/disputes` from someone who says a reported number is theirs covers the
  reports counting at that moment. Upholding stops counting only those reports; they are kept.
  `GET /v1/disputes/mine` shows the moderator's reason once decided.
- **Moderation** (`MODERATOR` or `ADMIN`): `/v1/moderation/summary`, `/reports`,
  `/reports/:id`, `/reports/:id/review`, `/disputes`, `/disputes/:id`, `/disputes/:id/review`.
  Reporters and people who dispute stay hidden, numbers stay masked, a reason of 10-500
  characters is required for every decision, decisions are audited, and moderators can't decide
  their own reports or disputes (a re-review goes to a different moderator).
- **Region totals:** `GET /v1/reports/regions` uses only the region a reporter chose to give,
  counts distinct reporters, and hides any region under 10. Regions are never inferred from a
  number.
- **Notifications:** `GET /v1/notifications`, `POST /v1/notifications/:id/read` and
  `POST /v1/notifications/read-all`. Sent for reviewed reports and disputes, share invitations,
  declines and ended shares, and new sign-ins (coarse browser and system label only). They never
  contain a location, phone number or email, and are kept for 30 days.
  `REPORTS_CLEANUP_INTERVAL_SECONDS` (default 3600) runs the retention sweep.

Evidence uploads stay disabled: there is no safe private storage.

## Synthetic telecom lab (Phase 9)

A sandbox that shows, with made-up towers and devices, why network positioning is approximate.
Everything is fictional: no real towers, places, coordinates, networks or phone numbers.

- **Scenarios:** `GET/POST /v1/simulation/scenarios`, `GET/DELETE /v1/simulation/scenarios/:id`.
  Create from a template (`DENSE_URBAN`, `HIGHWAY_CORRIDOR`, `RURAL_SPARSE`) and a seed;
  optional `towerCount`/`deviceCount` (1-20) and `ticks` (10-600). Up to 10 scenarios per user.
  Names are letters, numbers and spaces (up to 40) and are rejected if they contain a phone
  number. Each user sees only their own scenarios; admins have no extra access.
- **Deterministic:** the same template, seed and sizes always generate the same layout
  (`generateLayout` in `@tracegh/validators`), and playback is computed per tick in the browser
  (`frameAt`), so Reset replays exactly the same run. No telemetry is stored.
- **Grid only:** positions are unitless grid units (0-100), never latitude/longitude; database
  CHECK constraints reject coordinate keys and real-looking labels.
- **Isolated:** the simulation module imports no sharing, device, number or report code, makes
  no network or telecom calls, and its tables reference only the scenario owner.
- **Labelled:** every response carries `synthetic: true` and the `SYNTHETIC SIMULATION`
  watermark; the lab view has a striped banner, a SIMULATION watermark and a SYNTHETIC tag.
  Signed-in screen: `/lab`. Reference view: `/design-system/lab` (runs locally, no API calls).

## Web app screens (Phase 10)

Every approved screen is built in `apps/web/src/app`, against the real API through the
`/api/v1` proxy. Server data uses TanStack Query (keys under `private`, cleared on sign-out);
Zustand holds UI state only.

| Area | Routes |
|---|---|
| Public | `/` (landing), `/login`, `/register`, `/recover` |
| Signed in | `/overview`, `/lookup`, `/fraud`, `/reports`, `/reports/new`, `/notifications`, `/devices`, `/devices/:id/lost`, `/live`, `/live/share`, `/invitations/:id`, `/history`, `/lab`, `/settings` |
| Moderators and admins | `/admin/moderation` |
| Admins | `/admin` (overview), `/admin/audit` |

- **Real figures only:** `GET /v1/dashboard` returns the signed-in user's own counts plus
  platform-wide moderated categories (a category is hidden until 10 different reporters have an
  approved report in it); `GET /v1/admin/overview` returns platform totals (counts only). Daily usage is stored as counts per user and day
  (`lookup_daily_counts`), never which numbers were checked.
- **Settings:** `PATCH /v1/me` (display name and preferences), `POST /v1/me/password` (signs out
  other sessions), `GET/DELETE /v1/me/sessions`, `POST /v1/me/sessions/sign-out-others`.
- **Trails:** `GET /v1/sessions/trails` lists your own kept trails; `DELETE
  /v1/sessions/:id/history` deletes one after the session ends.
- **Audit:** `GET /v1/admin/audit` takes `action`, `outcome`, `from` and `to` filters and returns
  a masked actor. Role refusals are logged as `ACCESS_DENIED`.
- **Browser tests:** `apps/web/e2e/screens.spec.ts` loads each signed-in screen against a typed
  synthetic API stub (`e2e/api-stub.ts`) at 1440 and 390px in both themes, with an axe scan.

## Security notes

The Phase 11 review (threat model, authorization matrix, retention, cache policy, rate
limits, dependency audit and unresolved risks) is in
[docs/security/threat-model.md](docs/security/threat-model.md). **Real-user deployment is
blocked until a privacy and retention review approves it.**

- Only `*.example` env files are committed. Server secrets are never exposed as `NEXT_PUBLIC_*`.
- CORS allows only `APP_ORIGIN`; Helmet headers; 100 kB body limit; DTO whitelist validation.
- Every API response is `Cache-Control: no-store`. No service worker or offline cache.
- Web pages carry a per-request nonce Content Security Policy (`apps/web/src/proxy.ts`):
  scripts need the nonce, connections go only to this origin and the map tile host, and the
  app cannot be framed.
- In production, `APP_ORIGIN`, `API_ORIGIN` and `GOOGLE_CALLBACK_URL` must be `https://`, and
  the API docs at `/docs` are off unless `SWAGGER_ENABLED=true`.
- Rate limits: `RATE_LIMIT_PER_MINUTE` (300, every route, per IP),
  `AUTH_RATE_LIMIT_PER_MINUTE` (10), lookups 10/min and 100/day per user.
- Retention sweep: also deletes audit events after 12 months and expired sign-in sessions a
  day after expiry.
- Logs never include connection strings, secrets, coordinates or request bodies.
- Dependency install scripts are denied by default (`pnpm-workspace.yaml#allowBuilds`);
  security `overrides` there pin patched versions of build-tool dependencies.
- Zero paid services. Hosting candidates in IMPLEMENTATION.md §7 are unverified.

Phase 11 test suites: `apps/api/test/authorization.integration-spec.ts` (every route against
no sign-in, missing CSRF, wrong role, and another user's IDs as a stranger and as an admin;
plus a log scan), `apps/api/test/retention.integration-spec.ts`, and the browser suites
`apps/web/e2e/security.spec.ts` (CSP, storage, no service worker) and
`apps/web/e2e/performance.spec.ts` (MapLibre loads only on map pages, once).

## Release (Phase 12)

TraceGH is released as a **local Docker proof of concept**, not an internet deployment; real
users are blocked until a privacy review. [docs/release.md](docs/release.md) covers setup,
environment, health checks, the smoke test (`node infrastructure/scripts/smoke.mjs`), backups
and restore, upgrade and rollback, what hosting would need, and known limitations.

## CI

`.github/workflows/ci.yml` runs on pushes to `master` (and `main`) and on pull requests: frozen
install, format check, lint, typecheck, unit/e2e tests, integration tests against a PostgreSQL
service container, build, and the Playwright browser tests.
