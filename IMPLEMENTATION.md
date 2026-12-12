# TraceGH — Implementation blueprint

## 1. Product contract
Build a functional Ghana-focused phone intelligence, digital safety and consent-based location sharing POC. Zero paid services by default. Next.js App Router, TypeScript, NestJS, PostgreSQL, Prisma, pnpm workspace, Tailwind, shadcn/ui, TanStack Query, Zustand (UI state only), React Hook Form, Zod, MapLibre GL JS, Turf.js, Socket.IO, Recharts, Lucide, Swagger, Jest/Vitest/Playwright. Email/password and Google OAuth. Installable PWA; dark default and light alternative. Follow DESIGN.md and AGENTS.md. No native app in scope.

### Boundaries
A phone number is not a location identifier. Never infer location, subscriber identity, activity or current carrier from digits. Original allocation is not current carrier due to portability. No covert tracking, leaked databases, permission bypass, or real telecom positioning. Future provider interface disabled by default; any actual integration requires separate lawful authorization and review. Synthetic lab is isolated and cannot accept real numbers. Lost-device functionality is limited to previously enrolled, authorized devices and last known data; browser background tracking is unreliable. No claim of legal compliance without review of Ghana Data Protection Act 2012 (Act 843). Use synthetic fixtures until privacy review permits real participants.

## 2. Architecture
```text
apps/web       Next.js PWA
apps/api       NestJS REST + Socket.IO
packages/types shared DTO contracts
packages/validators shared pure validation
packages/constants versioned metadata
packages/config lint/TS configuration
infrastructure/docker local infrastructure
docs/design    approved Claude Design exports
```
Use a modular monolith; no microservices or Redis required for POC. PostgreSQL is source of truth. Single API instance for sockets; reconnect via authorized REST snapshot. Web uses same-origin API proxy where practical; socket origin explicitly allowlisted. UTC storage, Africa/Accra display. UUIDs for entities, E.164 for normalized numbers. Pin compatible stable versions and commit lockfile. Do not invent dependency versions.

## 3. Data model contract
Implement actual Prisma schema and migrations in phase 2; below is the normative entity specification. All IDs UUID unless noted. All mutable records have createdAt/updatedAt; timestamps UTC. Use explicit relations and foreign keys. Index all foreign keys and time-range queries. No plaintext secrets.

| Model | Fields and constraints |
|---|---|
| User | id, email unique normalized, passwordHash nullable, displayName, role USER/MODERATOR/ADMIN, status, verifiedAt nullable |
| OAuthIdentity | userId, provider, subject; unique(provider,subject) |
| RefreshSession | userId, tokenHash unique, expiresAt, revokedAt, familyId |
| NetworkProvider | id, name, code unique, sourceUrl |
| NumberPrefix | prefix, providerId, effectiveFrom, effectiveTo nullable, sourceUrl, datasetVersion; unique(prefix,effectiveFrom) |
| RegisteredDevice | ownerId, label, enrollmentCredentialHash, lastSeenAt nullable, revokedAt nullable; no hardware fingerprint |
| TrackingSession | ownerId, deviceId, status PENDING/ACTIVE/REVOKED/EXPIRED, expiresAt, historyEnabled default false |
| SessionViewer | sessionId, viewerId, acceptedAt nullable, revokedAt nullable; unique(sessionId,viewerId) |
| ConsentRecord | sessionId, actorId, action GRANT/REVOKE, policyVersion, scope, recordedAt; append-only |
| LocationPoint | sessionId, deviceId, latitude, longitude, accuracyM, capturedAt, receivedAt, clientEventId; unique(sessionId,clientEventId); index(sessionId,capturedAt) |
| FraudReport | reporterId, numberKey (server HMAC of E.164), maskedNumber, category, description, status PENDING/APPROVED/REJECTED/WITHDRAWN, incidentAt nullable |
| FraudEvidence | reportId, privateStorageKey, mimeType, size, digest; optional, disabled until safe private storage exists |
| ReportReview | reportId, moderatorId, decision, reason, createdAt |
| ReportDispute | reportId, requesterId, reason, status, resolvedAt |
| LostDeviceReport | ownerId, deviceId, status OPEN/RESOLVED, notes, createdAt |
| LookupHistory | userId, maskedNumber, originalProvider nullable, createdAt; opt-in, no raw numbers |
| AuditLog | actorId nullable, action, resourceType, resourceId nullable, outcome, requestId, createdAt; no coordinates/tokens |
| SimulatedDevice | scenarioId, syntheticLabel, syntheticCoordinates |
| SimulatedTower | scenarioId, syntheticLabel, syntheticCoordinates, coverageRadius |
| SimulationScenario | ownerId, name, seed, configuration JSON |
| Notification | userId, type, safePayload JSON, readAt nullable |

Database constraints: latitude [-90,90], longitude [-180,180], accuracy nonnegative; session expiry after creation; use SQL migration checks where Prisma cannot express constraints. Transactions for grant/revoke, moderation and refresh rotation. Cascade only where deletion is intended; audit records pseudonymized on account deletion. No cross-link between synthetic and real devices. Store no location history unless explicitly enabled; otherwise retain only latest point during active session. Proposed defaults: session 15 minutes, maximum 24 hours; history 24 hours, lookup history 7 days, audit 30 days. Review these defaults before real deployment. Scheduled cleanup plus expiry checks on every access; revoke deletes accessible session coordinates and stops streams. No public location links.

## 4. API contracts
Prefix `/v1`. JSON success `{data,meta?}`; errors `{code,message,requestId,details?}`. HTTP 400 validation, 401 unauthenticated, 403 unauthorized, 404 inaccessible object, 409 conflict, 429 rate limit. Pagination cursor + limit (default 20, max 100). Swagger DTO examples use fictional or masked numbers. All protected routes require authentication and resource authorization; never trust client role or owner ID.

| Method/path | Input / result | Access |
|---|---|---|
| POST /auth/register | email,password,displayName → account | public rate limited |
| POST /auth/login | email,password → session | public rate limited |
| GET /auth/google | initiate OAuth | public |
| GET /auth/google/callback | validated OAuth response → session | public |
| POST /auth/refresh | refresh cookie → rotated session | session |
| POST /auth/logout | revoke session | session |
| GET /me | profile | self |
| DELETE /me | confirmation → deletion workflow | self |
| POST /numbers/lookup | number → normalized, validFormat, originalProvider, currentProvider:null, reportSummary, datasetVersion | user |
| GET /numbers/providers | allocation metadata | user |
| GET /lookups | masked history | self |
| DELETE /lookups | clear history | self |
| POST /devices | label → enrollment challenge | self |
| POST /devices/:id/enroll | challenge → bound device credential | owner |
| GET /devices | enrolled devices | self |
| DELETE /devices/:id | revoke enrollment and sessions | owner |
| POST /sessions | deviceId,viewerId,duration,historyEnabled → pending | owner |
| POST /sessions/:id/accept | explicit scope confirmation | invited viewer |
| POST /sessions/:id/grant | explicit device-owner consent | owner |
| POST /sessions/:id/revoke | stop sharing | owner or viewer (own access) |
| GET /sessions | accessible sessions | participant |
| GET /sessions/:id/location | latest authorized point | participant |
| GET /sessions/:id/history | cursor, time range | participant, history consent |
| POST /sessions/:id/points | coordinates, accuracy, capturedAt, clientEventId | enrolled owner device, active grant |
| POST /lost-devices | deviceId,notes | owner |
| GET /lost-devices | own incidents | owner |
| PATCH /lost-devices/:id | resolve | owner |
| POST /reports | number,category,description,incidentAt | user |
| GET /reports/mine | own reports | self |
| POST /reports/:id/dispute | reason | authenticated requester |
| GET /moderation/reports | pending queue | moderator/admin |
| POST /moderation/reports/:id/review | decision,reason | moderator/admin |
| GET /dashboard | scoped metrics | user |
| GET /notifications | safe notifications | self |
| PATCH /notifications/:id/read | mark read | self |
| GET /admin/audit | redacted audit | admin |
| GET /health | liveness | public, minimal |
| GET /ready | dependency readiness | deployment health check |

Simulation endpoints under `/v1/simulation/scenarios`: create/list/read/delete own synthetic scenarios; no real identifiers, no external telecom calls. Validate schema and cap scenario size. Prefer local deterministic simulation rather than storing telemetry.

### WebSocket contract
Namespace `/sharing`; authenticate handshake, validate Origin, authorize each subscription and recheck before emitting. Client `session:subscribe {sessionId}`; server `session:location {sessionId,latitude,longitude,accuracyM,capturedAt,receivedAt}`, `session:ended {sessionId,reason}`, `session:status`. Use REST for point ingestion to simplify idempotency. On revoke/expiry remove room membership immediately, invalidate caches and clear viewer UI. Never broadcast to global rooms. Reconnect requires fresh authorization. No coordinates in logs or notifications.

## 5. Domain behavior
### Number intelligence
Parse Ghana local and +233 input using libphonenumber-js; reject non-GH and malformed input. Distinguish possible vs valid format, not active service. Match longest applicable prefix against versioned NCA allocation data; verify official source before importing; unknown returns unknown. No fabricated allocation table. Current provider and identity always unavailable absent authorized integration. Rate limit exact lookups; no bulk search or export. Fraud reports use HMAC key separate from JWT secrets; do not expose reporter identity or raw allegations. Approved report counts are community signals, not proof. Use neutral labels (no reports / limited reports / multiple moderated reports); no automatic criminal attribution. Moderation, dispute and correction workflows mandatory.

### Location and devices
Owner signs in on device, enrolls with short-lived one-time challenge, chooses named viewer and scope, confirms sharing, then browser requests geolocation permission. Viewer accepts invitation; only active grant permits access. Show persistent sharing indicator, expiry countdown and stop control. Use watchPosition over HTTPS; clearWatch on stop, logout or unmount. Throttle uploads (proposed 5–15 seconds, configurable), reject invalid/stale points, display accuracy and timestamp, never present stale location as live. Permission denial ends or leaves session inactive; no fallback covert collection. PWA service worker must not cache sensitive API responses or attempt background GPS. Lost-device screen links to official OS recovery services; last known data only if separately authorized and still retained. No remote wipe or device lock claims.

### Mapping
MapLibre with licensed tile source and attribution; use verified Ghana boundary GeoJSON with license/provenance. Default Ghana extent; map layers for regions, roads, authorized points, accuracy circles, opted-in trails and coarse regional report aggregates only when supported by voluntarily supplied region data. Suppress small aggregates (proposed minimum 10 distinct reports); never infer incident region from number prefix. Satellite/terrain optional only with lawful free tiles; otherwise disable with explanation. Synthetic lab uses distinct map and banner. No fake real-world heatmaps.

### Security
Argon2id password hashing, secure HttpOnly SameSite cookies, CSRF protection for cookie-authenticated mutations, short-lived access tokens, refresh rotation/reuse detection, OAuth state/nonce/PKCE where supported, verified Google identity; never silently link accounts by email alone. Explicit CORS, CSP, Helmet, DTO whitelist, request size limits, per-user/IP rate limits, secrets outside git, redacted logs. No admin access to private coordinates by default. Verify object-level authorization on every query and socket. Google credentials supplied by user; email verification/reset require configured delivery or clearly documented local-only test mode; do not expose tokens in deployed logs. Evidence uploads disabled unless private storage, type/size validation and safe handling available. Threat model stalking, enumeration, false reports, credential theft and socket leakage. Provide deletion/export of own data with reauthentication. Real-user pilot requires privacy and retention review.

## 6. Phase execution plan
For every phase: inspect repository and PROGRESS.md; implement only authorized scope; run relevant lint/typecheck/unit/integration/build and E2E checks; record commands, actual outcomes, changed files, migrations, blockers and manual checks. Stop and request approval. Never mark a failed or skipped mandatory check as passed. Phase N cannot bypass prior incomplete gates.

### Phase 1 — Foundation
Initialize pnpm workspace, Next/Nest apps, shared packages, Docker PostgreSQL, env examples, CI, scripts dev/build/lint/typecheck/test, health endpoints. Configure strict TS, formatting, lockfile, README. Acceptance: fresh clone installs with frozen lockfile, database starts, both apps build and health responds; no secrets committed.

### Phase 2 — Database/auth
Implement schema, constraints, migration, synthetic seed, auth and RBAC guards, Google OAuth configuration, privacy endpoints. Acceptance: migrate clean DB, register/login/logout/refresh tests, OAuth mocked tests plus manual configured test, CSRF and cross-account denial tests. Missing Google credentials explicitly block live OAuth verification.

### Phase 3 — Number intelligence
Implement parsing, source-backed prefix import, provider abstraction disabled for privileged operations, lookup DTOs and rate limits. Acceptance: local/international equivalent, malformed/non-GH rejected, unknown prefix handled, current carrier never guessed, no bulk enumeration, Swagger examples.

### Phase 4 — Design gate and system
STOP before frontend integration. Generate complete Claude Design brief from DESIGN.md and ask user to supply all screen exports. Do not invent approval or call Claude automatically. Review desktop/mobile, both themes and all states; record user approval and export paths. Only after approval implement tokens, reusable primitives and shell. Acceptance: approved screen inventory, visual comparison, keyboard navigation, responsive layout, theme persistence. If design exports unavailable, phase remains BLOCKED.

### Phase 5 — Mapping
Implement map adapter, boundary data, layer controls, attribution, responsive map, search for public places only using policy-compliant provider or local dataset. Acceptance: Ghana extent, zoom/rotate/fullscreen, layer toggle, fallback on tile failure, no private location leakage; verify tile terms.

### Phase 6 — Sharing
Implement enrollment prerequisite, sessions, consent, point ingestion, authorized socket streams, expiration and cleanup. Acceptance: two test accounts, permission granted/denied, revoked/expired session, cross-user REST/socket denial, duplicate event, stale point, reconnect and cleanup tests. No background tracking promise.

### Phase 7 — Device recovery
Complete own-device list, revoke, last seen, lost incident and safe export. Acceptance: only owner sees devices; revoked device cannot upload; unavailable/expired location correctly shown; no arbitrary phone lookup for recovery.

### Phase 8 — Fraud intelligence
Implement reporting, moderated aggregates, disputes, safe notifications and risk labels. Acceptance: unreviewed reports excluded, duplicate/spam limits, moderation authorization, withdrawal/correction, no personal data in public responses. Regional aggregate only with valid region data and threshold.

### Phase 9 — Synthetic telecom lab
Build isolated seeded scenarios, fictional devices/towers, coverage circles, illustrative uncertainty and movement animation. No real numbers, tower datasets or network interfaces. Acceptance: deterministic reset, explicit simulation watermark, isolation from live records, no external calls.

### Phase 10 — Dashboard/reporting
Integrate approved design across screens, scoped metrics, charts, filters, accessible tables, safe exports and alerts. Acceptance: actual API metrics, no invented production stats, loading/empty/error states, mobile layout, visual regression against approved exports.

### Phase 11 — Security/privacy/performance
Review threat model, retention jobs, data deletion, OAuth/cookie configuration, rate limits, authorization matrix, dependency audit, PWA cache policy and map performance. Acceptance: negative authorization suite, no sensitive logs/cache, retention verified, accessibility checks, documented unresolved risks. Real-user deployment blocked pending privacy review.

### Phase 12 — Release
Run full CI and Playwright journeys, verify Swagger, deploy only if free terms verified, document environment and rollback, backup/restore exercise, smoke test. Acceptance: reproducible setup, all mandatory checks pass, known limitations documented, user approves release. If hosting unavailable deliver local Docker POC, not a false deployment claim.

## 7. Infrastructure and operations
Local Docker Compose is baseline; Vercel Hobby (check noncommercial eligibility), Render free API (check sleep/socket limits), Neon/Supabase free database are candidates, not guarantees. No paid plan or billing-enabled service without approval. Free tile/search quotas and attribution must be verified. Use hosting subdomains; Google OAuth requires configured redirect URLs. Environment keys: DATABASE_URL, DIRECT_URL if needed, APP_ORIGIN, API_ORIGIN, JWT_SECRET, REFRESH_SECRET, NUMBER_HMAC_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL, MAP_STYLE_URL, SESSION_MAX_MINUTES, RETENTION_HOURS. Never expose server secrets as NEXT_PUBLIC. Document migrations, health checks, connection pooling, backups and rollback. No offline sensitive cache; PWA shell only. API cold starts and socket disconnects must have explicit UI states.

## 8. Release definition
Functional number lookup, scoped dashboard, real consent-based sharing, own-device recovery, moderated reports, synthetic lab, approved responsive UI, dark/light themes, auth, Swagger and reproducible tests. No real telecom tracking or identity lookup. Zero-cost is a target subject to provider terms. All implementation decisions and unresolved blockers recorded in PROGRESS.md.
