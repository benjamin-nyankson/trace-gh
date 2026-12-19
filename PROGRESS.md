# TraceGH — Implementation progress

Status: RELEASED as a local Docker proof of concept. All 12 phases COMPLETE and approved; release approved by the owner via "approved, release" (2026-12-19). Real-user deployment blocked pending a privacy review.

| Phase | Status | Validation | Approval |
|---|---|---|---|
| 1 Foundation | COMPLETE | lint/format/typecheck/test/integration/build pass; fresh-copy frozen install pass; Docker Compose verified 2026-12-12 (see Phase 4 record); GitHub CI not executed (no remote) | Approved via "phase 2" (2026-12-12) |
| 2 Database/auth | COMPLETE | format/lint/typecheck pass; 83 unit/e2e + 40 integration tests pass; clean-DB migration pass; fresh-copy frozen install pass; manual live Google OAuth pass (2026-12-12) | Approved via "phase 3" (2026-12-12) |
| 3 Number intelligence | COMPLETE | format/lint/typecheck/build pass; 101 unit/e2e + 57 integration tests pass; frozen-lockfile install pass; built-API HTTP smoke pass | Approved via "phase 4" (2026-12-12) |
| 4 Design gate/system | COMPLETE | 23 of 23 screens approved; format/lint/typecheck/test/build pass; web 16 unit tests + 26 Playwright browser tests (keyboard, layouts 1440/1024/768/390 in both themes, theme persistence, axe WCAG 2.1 AA) pass; frozen-lockfile install pass | Approved via "phase 5" (2026-12-12) |
| 5 Mapping | COMPLETE | format/lint/typecheck/test/build pass; web 46 unit tests + 35 Playwright browser tests pass (2 consecutive clean runs + final run); frozen-lockfile install pass; live OpenFreeMap check in both themes at 1440/900/390 | Approved via "phase 6" (2026-12-13) |
| 6 Sharing | COMPLETE | format/lint/typecheck/test/build pass; 174 unit/e2e tests (validators 41, web 59, API 71, constants 3) + 86 integration tests (29 new sharing) + 35 Playwright tests pass; clean-DB migration pass; frozen-lockfile install pass; live two-account smoke through the web proxy pass | Approved via "phase 7" (2026-12-13) |
| 7 Device recovery | COMPLETE | format/lint/typecheck/test/build pass; 179 unit/e2e tests (validators 43, web 59, API 74, constants 3) + 103 integration tests (16 new device recovery, 1 new schema) + 35 Playwright tests pass; clean-DB migration and schema-drift check pass; frozen-lockfile install pass | Approved via "phase 8" (2026-12-13) |
| 8 Fraud intelligence | COMPLETE | format/lint/typecheck/test/build pass; 188 unit/e2e tests (validators 45, web 59, API 81, constants 3) + 121 integration tests (16 new fraud, 2 new schema) + 35 Playwright tests pass; clean-DB migration, legacy-data migration and schema-drift checks pass; frozen-lockfile install pass | Approved via "phase 9" (2026-12-13) |
| 9 Synthetic lab | COMPLETE | format/lint/typecheck/test/build pass; 200 unit tests (validators 53, web 63, API 81, constants 3) + 132 integration tests (11 new lab) + 40 Playwright tests (5 new lab) pass; clean-DB migration, legacy-row migration and schema-drift checks pass; frozen-lockfile install pass | Approved via "phase 10" (2026-12-13) |
| 10 Dashboard | COMPLETE | format/lint/typecheck/test/build pass; 210 unit tests (validators 53, web 72, API 82, constants 3) + 143 integration tests (9 new dashboard, 2 new trails) + 100 Playwright tests (60 new: 14 signed-in screens at 1440/390 in both themes with axe, plus 4 journeys) pass; clean-DB migration and schema-drift check pass; frozen-lockfile install pass | Approved via "phase 11" (2026-12-13) |
| 11 Security/privacy | COMPLETE | format/lint/typecheck/test/build pass; 215 unit tests (validators 53, web 75, API 84, constants 3) + 155 integration tests (8 negative authorization, 4 retention new) + 113 Playwright tests (11 CSP/storage, 2 map performance new) pass; `pnpm audit` clean; frozen-lockfile install pass | Approved via "phase 12" (2026-12-19) |
| 12 Release | COMPLETE | format/lint/typecheck/test/build pass; 215 unit + 155 integration + 113 Playwright tests pass; Swagger 73 routes verified; backup/restore exercise pass; smoke 14/14 on production builds and on the Docker release; pushed to origin/master 2026-12-19 (GitHub CI result not checked here) | Approved via "approved, release" (2026-12-19) |

## Confirmed decisions
TraceGH; Ghana; free POC; email/password + Google; dark and light, dark default; Claude Design all screens before integration; uploaded dashboard primary reference; phase-by-phase approval.

## Proposed decisions to verify
Retention durations, session limits, risk aggregation threshold, hosting providers, light palette and typography. Verify NCA allocation dataset, Google credentials, free hosting terms, privacy obligations and trademark/name availability. No authorized telecom API established. Real subscriber tracking and identity lookup excluded. Evidence storage and email delivery conditional on safe free configuration.

---

## Phase 1 record

- **Phase / status / date:** Phase 1 Foundation / COMPLETE (awaiting approval) / 2026-12-12.
- **Scope and acceptance criteria:** pnpm workspace, Next.js and NestJS apps, shared packages, Docker PostgreSQL, env examples, CI, dev/build/lint/typecheck/test scripts, health endpoints, strict TS, formatting, lockfile, README. Acceptance: fresh clone installs with frozen lockfile, database starts, both apps build, health responds, no secrets committed.

### Acceptance result
| Criterion | Result |
|---|---|
| Fresh clone installs with frozen lockfile | PASS: trackable files copied (no node_modules/dist/.env) to a clean directory; `pnpm install --frozen-lockfile` exit 0, then format/lint/typecheck/test/build/integration all exit 0 there |
| Database starts | PASS via local fallback: disposable PostgreSQL 18 cluster (installed binaries, port 55432, synthetic password); `/v1/ready` returned 200 `database: up`. **Docker Compose path NOT executed**: Docker is not installed on this machine |
| Both apps build | PASS: `pnpm build` exit 0 (API `nest build`; web `next build`, Next 16.5.1 Turbopack) |
| Health responds | PASS: built API `GET /v1/health` 200, `GET /v1/ready` 200 (DB up) / 503 `NOT_READY` (DB stopped), `/docs` 200; built web `GET /health` 200, `GET /` 200, proxy `GET /api/v1/health` 200 |
| No secrets committed | PASS: only `*.example` env files; `.gitignore` excludes `.env*`; pattern scan found only intentional synthetic placeholders (CI throwaway DB password, `change-me-local-only`, a test string). Not a git repository yet, so nothing has been committed |

### Changed files (all new; existing contract files untouched apart from this file)
- Root: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.nvmrc`, `.gitignore`, `.gitattributes`, `.editorconfig`, `.prettierrc.json`, `.prettierignore`, `eslint.config.mjs`, `README.md`, `PROGRESS.md` (updated)
- CI: `.github/workflows/ci.yml`
- `packages/config`: `package.json`, `eslint.config.js`, `tsconfig.base.json`, `tsconfig.library.json`, `tsconfig.nest.json`, `tsconfig.next.json`
- `packages/constants`, `packages/types`, `packages/validators`: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `src/index.ts`, tests (`src/index.test.ts`, `vitest.config.ts`; types has no runtime and no tests)
- `apps/api`: `package.json`, `nest-cli.json`, `tsconfig.json`, `tsconfig.build.json`, `vitest.config.ts`, `vitest.integration.config.ts`, `.env.example`; `src/main.ts`, `src/app.module.ts`, `src/app.setup.ts`, `src/config/{env.ts,config.module.ts,env.spec.ts}`, `src/common/{express.d.ts,request-id.middleware.ts,app-http.exception.ts,http-exception.filter.ts}`, `src/database/{database-health.ts,pg-database-health.ts,database.module.ts}`, `src/health/{health.controller.ts,health.service.ts,health.dto.ts,health.module.ts,health.service.spec.ts}`; `test/{create-test-app.ts,app.e2e-spec.ts,readiness.integration-spec.ts}`
- `apps/web`: `package.json`, `next.config.ts`, `tsconfig.json`, `postcss.config.mjs`, `vitest.config.ts`, `.env.example`, `src/app/{layout.tsx,page.tsx,globals.css}`, `src/app/health/{route.ts,route.test.ts}`
- Infrastructure/docs: `infrastructure/docker/docker-compose.yml`, `infrastructure/docker/.env.example`, `docs/design/README.md`

### Migrations
None. The Prisma schema and migrations are Phase 2 scope.

### Commands executed and exit codes (final run, project directory)
| Command | Exit | Result |
|---|---|---|
| `pnpm install` | 1, then 0 | First run failed with `ERR_PNPM_IGNORED_BUILDS` (@scarf/scarf, @swc/core). Fixed by explicitly denying both in `allowBuilds`; rerun exit 0 |
| `pnpm format:check` | 1, then 0 | 10 files unformatted; `pnpm format` applied; recheck exit 0 |
| `pnpm lint` | 1, then 0 | 12 errors fixed (see decisions); `--max-warnings=0`, 0 problems |
| `pnpm typecheck` | 1, then 0 | 5 API errors fixed (Express request augmentation, `import type` in decorated signatures, Swagger property type) |
| `pnpm test` | 0 | constants 3/3, validators 14/14, web 1/1, API 24/24 (3 files: config, service, e2e). **42 tests passed** |
| `DATABASE_URL=… pnpm test:integration` | 0 | 1/1 against real PostgreSQL 18 |
| `pnpm build` | 0 | packages, API and web built |
| Built API + web runtime smoke (curl) | n/a | All endpoints as listed above |
| Invalid `DATABASE_URL` startup | 1 (expected) | Fails fast with variable name only; secret value not printed |
| `pnpm --filter @tracegh/api dev` (60 s timeout) | 143 (timeout SIGTERM, expected) | Watch compile "Found 0 errors", API listened, then stopped |
| Fresh copy: `install --frozen-lockfile`, `format:check`, `lint`, `typecheck`, `test`, `build`, `test:integration` | all 0 | |

### Test coverage of note
Envelope `{data}` / `{code,message,requestId,details?}`; `/health` live while DB down; `/ready` 200/503; real pg probe against an unreachable address reports down without leaking credentials; unknown route 404 envelope; malformed JSON 400; 101 kB+ body 413; request-ID reuse and unsafe-ID replacement; Helmet CSP/nosniff, no `x-powered-by`; CORS allows only `APP_ORIGIN`; Swagger documents both endpoints, the error schema and the 503 response, and can be disabled; env validation never echoes values.

### Skipped checks and reasons
- **Docker Compose (`pnpm db:up`)** not executed: Docker is not installed. The compose file uses verified tag `postgres:18.7-alpine`, a loopback-only port and a health check, but it is untested here.
- **GitHub Actions CI** not executed: the directory is not a git repository and nothing has been pushed. Action majors (checkout v7, setup-node v7, pnpm/action-setup v6) checked against latest GitHub releases.
- **Playwright/E2E browser tests** not set up: there are no UI journeys before the design gate. Planned for later phases.

### Security/privacy checks
Helmet, exact-origin CORS with credentials, 100 kB JSON/urlencoded limit, `ValidationPipe` whitelist + forbidNonWhitelisted, safe request IDs (log-injection resistant), generic 500 messages, DB errors logged by code only (log scan for password/port/user: 0 matches), `/health` exposes no version/dependency info, `Cache-Control: no-store` on probes, web Permissions-Policy denies geolocation/camera/microphone by default, Postgres bound to 127.0.0.1, dependency install scripts denied by default, no paid services added.

### Decisions and deviations (for review)
1. **Versions** (verified on npm 2026-12-12, exact pins): Next 16.5.1, React 19.3.1, NestJS 12.6.3, TypeScript **6.0.3** (not 7.0.2: typescript-eslint 8.75 and eslint-config-next require <6.1; Nest CLI bundles ~6.0), ESLint **9.39.5** (not 10: eslint-plugin-react/import/jsx-a11y support only ≤9), Vitest 5.1.2, Zod 4.6.7, Tailwind 4.3.5, pg 8.23.1, Node 24, pnpm 12.21.0. Prisma `latest` is `8.0.0-rc.43` (a release candidate); recommend stable **7.10.1** for Phase 2.
2. **ESM throughout**: NestJS 12 is ESM-only, so all packages use `"type": "module"` with NodeNext resolution.
3. **Vitest for all tests** (IMPLEMENTATION.md allows Jest/Vitest): Jest with ESM is fragile. The API uses `unplugin-swc` so decorator metadata for Nest DI is emitted.
4. **Readiness probe uses `pg` directly** behind a `DATABASE_HEALTH` interface. Prisma (also pg-based via `@prisma/adapter-pg`) can implement the same contract in Phase 2 without changing the controller.
5. **Shared packages compile to `dist/`**; root scripts build them first (no Turborepo added).
6. **Env loading**: API reads `apps/api/.env` via Node's built-in `process.loadEnvFile`, validated with Zod. Phase 2+ keys are documented in `.env.example` but not yet read.
7. **Web is a placeholder page only.** No tokens, fonts, shadcn, PWA or theme work, pending the Phase 4 design gate. Same-origin proxy `/api/v1/*` → `API_ORIGIN/v1/*` configured.
8. **Lint rule overrides** (scoped, with comments): `consistent-type-imports` off for the API (Nest DI needs runtime class references); `no-unsafe-class-instance-assignment` off for the API (Nest types options as classes but documents object literals); `no-unsafe-*` off in tests for supertest's `any` bodies.
9. **`allowBuilds`**: `@scarf/scarf` (install telemetry) and `@swc/core` postinstall denied; verified that the SWC native binary works without it.
10. Prettier ignores `*.md` so the user-authored contract documents are never reformatted.

### Blockers / manual checks for the user
- Docker is not installed. To verify the Docker path: install Docker Desktop (free for personal/small use; check eligibility), then `cp infrastructure/docker/.env.example infrastructure/docker/.env && pnpm db:up`, set `DATABASE_URL` in `apps/api/.env`, run `pnpm test:integration`. Local fallback (documented in README): a disposable cluster from installed PostgreSQL 18 binaries.
- Not a git repository: `git init` and the first commit/push require your authorization. CI runs only once pushed to GitHub.
- Phase 6 note: the web `Permissions-Policy` currently denies geolocation and must be changed to `geolocation=(self)` when consent-based sharing is implemented.

### User approval (actual message/date)
Phase 1 was authorized by "Start Phase 1 of TraceGH" (2026-12-12). Approved implicitly by the user's "phase 2" message (2026-12-12), which authorized Phase 2.

### Next eligible phase
Phase 2 — Database/auth (requires explicit approval). Live Google OAuth verification will additionally require user-supplied Google credentials.

---

## Phase 2 record

- **Phase / status / date:** Phase 2 Database/auth / COMPLETE (manual live Google OAuth test passed after the owner supplied credentials) / 2026-12-12.
- **Authorization:** user message "phase 2" (2026-12-12), recorded as approval of Phase 1 and authorization of Phase 2.
- **Scope and acceptance criteria:** schema, constraints, migration, synthetic seed, auth and RBAC guards, Google OAuth configuration, privacy endpoints. Acceptance: migrate a clean DB; register/login/logout/refresh tests; mocked OAuth tests plus a manual configured test; CSRF and cross-account denial tests. Missing Google credentials explicitly block live OAuth verification.

### Acceptance result
| Criterion | Result |
|---|---|
| Migrate clean DB | PASS: every integration run creates an empty `tracegh_it_*` database, applies `prisma migrate deploy`, asserts all migrations finished, then drops it. `prisma migrate diff` (DB vs schema) reports an empty diff, so no drift |
| Register/login/logout/refresh tests | PASS: 10 integration tests (registration and normalisation, duplicate 409, validation and over-posting 400, generic 401, rotation, reuse detection revoking the whole sign-in, logout revoking a copied access token immediately, refresh after logout 401) |
| OAuth mocked tests | PASS: 8 integration tests with a mocked Google client (state, nonce and PKCE S256 binding, first sign-in creates a verified OAuth-only account, repeat sign-in reuses it, forged state, missing transaction cookie, provider error, failed exchange, unverified email, no silent linking by email, recent-sign-in reauthentication) and 6 unit tests of ID-token verification with locally generated RS256 keys (valid, unverified email, wrong nonce, audience, issuer, expired) |
| OAuth manual configured test | PASS (2026-12-12): owner-supplied Google Web client, callback `http://localhost:4000/v1/auth/google/callback`. `GET /v1/auth/google` returned 302 to Google with `redirect_uri`, `state`, `nonce`, `code_challenge_method=S256` and an HttpOnly Lax `tgh_oauth` cookie. The owner signed in in a real browser, landed on `APP_ORIGIN/?auth=success` and saw their profile at `GET /v1/me`. DB check: one `USER`/`ACTIVE` account with no password hash and `verifiedAt` set; one `google` identity linked to it; one active refresh session stored as a hash only; audit `AUTH_OAUTH_REGISTER`/`SUCCESS` with actor and request ID. API log (31 lines): 0 matches for email addresses, JWTs, authorization codes, tokens or secrets. Unconfigured case still returns 503 `OAUTH_NOT_CONFIGURED` (tested) |
| CSRF tests | PASS: e2e tests for a missing token, a header/cookie mismatch, a foreign Origin, the allowed origin, and token cookie attributes; unit tests for forged, unsigned and foreign-key tokens. Login and register are CSRF-protected too |
| Cross-account denial tests | PASS: user B cannot revoke user A's session (404, A unaffected; B's list excludes A's); USER and MODERATOR get 403 on the admin audit log; demotion, suspension and deletion take effect on the very next request |

### Changed files
- Root: `package.json` (lint runs `prisma generate`; `db:migrate`, `db:seed`), `pnpm-workspace.yaml` (`allowBuilds` for `prisma`/`@prisma/engines`), `pnpm-lock.yaml`, `.gitignore` (`src/generated/`), `.prettierignore`, `README.md`, `PROGRESS.md`
- `packages/config/eslint.config.js` (ignore generated client)
- `packages/constants/src/index.ts` (CSRF header, roles, account limits, deletion phrase, proposed auth defaults, OAuth result reasons, new error codes); `packages/types/src/index.ts` (profile, CSRF, session and audit DTOs); `packages/validators/src/index.ts` (+tests: email normalisation, register/login schemas)
- `apps/api`: `package.json`, `tsconfig.json`, `prisma.config.ts`, `.env.example`, `vitest.integration.config.ts`; `prisma/schema.prisma`, `prisma/migrations/20261212091107_init/migration.sql`, `prisma/migrations/migration_lock.toml`
- `apps/api/src`: `app.module.ts`, `app.setup.ts`, `config/env.ts` (+spec), `common/{crypto.ts,express.d.ts,http-exception.filter.ts}`, `prisma/{prisma.service.ts,prisma.module.ts,prisma-database-health.ts,seed.ts}`, `audit/{audit.service.ts,audit.module.ts}`, `auth/` (`auth.controller.ts`, `auth.service.ts`, `auth.module.ts`, `auth-context.ts`, `cookies.ts`, `csrf.service.ts`, `password.service.ts`, `token.service.ts`, `refresh-session.service.ts`, `profile.ts`, `dto/auth.dto.ts`, `decorators/*`, `guards/{auth,csrf,roles}.guard.ts`, `google/google-oauth.{client,service}.ts`, specs), `users/{me.controller.ts,me.service.ts,me.dto.ts,users.module.ts}`, `admin/{admin-audit.controller.ts,admin.module.ts}`, `health/{health.controller.ts,health.module.ts}`
- Removed: `src/database/pg-database-health.ts`, `src/database/database.module.ts` (readiness now via Prisma, as planned in Phase 1)
- `apps/api/test`: `create-test-app.ts`, `app.e2e-spec.ts`, `integration/{global-setup.ts,test-client.ts}`, `{auth,oauth,schema,readiness}.integration-spec.ts`

### Migrations
`20261212091107_init`: all 21 models from IMPLEMENTATION.md §3, enums, foreign keys and indexes (all FKs, time ranges), plus hand-written SQL:
- CHECK constraints: normalised email, display name length, refresh/session expiry after creation, session maximum 24 h, latitude [-90,90], longitude [-180,180], accuracy ≥ 0, clientEventId length, prefix digits, prefix effective range, evidence size > 0, tower radius > 0.
- Append-only trigger on `consent_records`; the only allowed update is pseudonymising the actor to NULL.
- Applied with `prisma migrate deploy` (non-destructive). No resets outside disposable test databases.
- 2026-12-12: also applied with `prisma migrate deploy` (exit 0) to the owner's local `tracegh` database (PostgreSQL 18.7, port 5432) after a read-only check confirmed it was empty; `prisma migrate status`: up to date. That database now holds the owner's Google test account.

### Commands executed and exit codes (final runs)
| Command | Exit | Result |
|---|---|---|
| `pnpm --filter @tracegh/api add …` | 1, then 0 | `ERR_PNPM_IGNORED_BUILDS` for prisma/@prisma/engines; allowed explicitly; reinstall exit 0 |
| `prisma validate` / `prisma generate` | 0 | |
| `prisma migrate dev --name init --create-only`, then `prisma migrate deploy` | 0 | Applied to the disposable dev DB; `migrate status` up to date; `migrate diff` empty |
| `pnpm format:check` | 1, then 0 | Generated Prisma client flagged; excluded from Prettier/ESLint (git-ignored generated code) |
| `pnpm lint` | 1, then 0 | 7 errors fixed (prisma.config.ts added to tsconfig, nullish coalescing, optional chain, unsafe `any` in tests, empty class in spec) |
| `pnpm typecheck` | 0 | |
| `pnpm test` | 0 | constants 3, validators 21, web 1, API 58: **83 passed** |
| `DATABASE_URL=… pnpm test:integration` | 0 | **40 passed** (auth 19, schema 11, OAuth 8, readiness 2); temporary databases dropped (0 left) |
| Mutation check (reuse detection disabled) | expected fail | Reuse test failed as intended; file restored |
| `pnpm build` | 0 | |
| `prisma db seed` without `SEED_USER_PASSWORD` | 1 (expected) | Refuses; no default password |
| `prisma db seed` with a synthetic password (twice) | 0 | 4 `*.tracegh.test` accounts; idempotent |
| Built API smoke (curl): CSRF → login (mixed-case email) → `/me` → admin audit → refresh → logout → `/me` | n/a | 403 without CSRF, 200, 200, 200, 200, 204, 401; `/auth/google` 503; Swagger 14 paths; API log scan for secrets/passwords/hashes/tokens: 0 matches |
| Fresh copy (no node_modules/dist/generated/.env): `install --frozen-lockfile`, format, lint, typecheck, test, test:integration, build | all 0 | |
| Live OAuth run: `prisma migrate deploy` on owner DB; `pnpm --filter @tracegh/api build`; built API started with throwaway `JWT_SECRET`/`REFRESH_SECRET` passed as process env (not written to `.env`); web dev server | 0, 0 | `/v1/ready` 200 (database up); browser sign-in PASS (see acceptance table) |

### Skipped checks and reasons
- **Docker Compose / GitHub CI**: still not executable here (no Docker, not a git repo). Carried over from Phase 1. CI needs no change: the service container user can `CREATE DATABASE`.
- **Email verification / password reset**: not implemented. No email delivery is configured, and DESIGN.md forbids fake delivery. Needs a decision (see below).

### Security/privacy checks
Argon2id (19 MiB, t=2, p=1) with a dummy hash to equalise timing on unknown accounts. HttpOnly cookies (`__Host-` prefix when secure). Short-lived HS256 access JWTs; separate HKDF-derived keys for access tokens, OAuth state and CSRF. Refresh tokens stored only as HMAC, rotated, with reuse detection and atomic claim. Every request re-checks the session family, user status and role in the database. Signed double-submit CSRF plus an Origin allowlist on all mutations. Per-IP auth rate limit (429 tested). OAuth with state, nonce, PKCE S256 and a verified `email_verified`, never linking by email. Audit entries carry identifiers and outcomes only. Account deletion pseudonymises audit, consent, report, review and dispute references. Export and deletion require reauthentication. No coordinates in logs. Admin role grants no location access (no location endpoints exist yet).

### Decisions and deviations (for review)
1. **Prisma 7.10.1** (stable) with `@prisma/adapter-pg`; generated client in `apps/api/src/generated` (git-ignored; generated by build/test/lint scripts). Prisma install scripts allowed (needed for the migration engine).
2. **Nullable foreign keys for pseudonymisation**: `FraudReport.reporterId`, `ReportReview.moderatorId`, `ReportDispute.requesterId`, `ConsentRecord.actorId` and `AuditLog.actorId` use `ON DELETE SET NULL` so moderation, consent and audit history survive account deletion without identifying the person.
3. **Enum values chosen** where §3 left them open: `UserStatus` ACTIVE/SUSPENDED; `ReviewDecision` APPROVE/REJECT; `DisputeStatus` OPEN/UPHELD/DISMISSED; `AuditOutcome` SUCCESS/FAILURE/DENIED. `RegisteredDevice.enrollmentCredentialHash` is nullable until enrollment completes (Phase 6/7).
4. **Endpoints added beyond the §4 table** (all self-scoped): `GET /v1/auth/csrf`, `GET /v1/me/sessions`, `DELETE /v1/me/sessions/:id`, `POST /v1/me/export`. `GET /v1/admin/audit` (in the table) was implemented now to exercise RBAC.
5. **CSRF key derived from `JWT_SECRET`** via HKDF rather than adding a new environment key; §7's key list is unchanged.
6. **Refresh policy (PROPOSED)**: 15-minute access, 7-day sliding refresh, strict rotation. Two tabs refreshing at the same moment would trigger reuse detection and sign the user out, so the Phase 4+ client must serialise refreshes.
7. **Registration returns 409 for an existing email**, which reveals whether an account exists (enumeration). Mitigated by rate limiting; a non-enumerating flow needs email delivery. Logged for Phase 11.
8. **Google sign-in result is a redirect** to `APP_ORIGIN/?auth=success|error&reason=…`. The web page that handles it arrives after the design gate.
9. **OAuth-only reauthentication**: export/delete require a sign-in within `REAUTH_WINDOW_MINUTES` (default 10).
10. **Seed** creates only four synthetic `*.tracegh.test` accounts; no allocation data (Phase 3 requires a verified NCA source).

### Blockers / decisions requiring approval
- **Email delivery decision**: verification and password reset need a configured free provider, or approval of a clearly labelled local-only test mode. Until then accounts stay `verifiedAt = null` and there is no password reset.
- Carried over: Docker not installed; not a git repository (commit/push need authorization).
- Owner's `apps/api/.env` still has empty `JWT_SECRET` and `REFRESH_SECRET` (the live test passed them as process env). Set two distinct random values of 32+ characters before running the API from `.env` alone.

### User approval (actual message/date)
Approved implicitly by the user's "phase 3" message (2026-12-12), which authorized Phase 3.

### Next eligible phase
Phase 3, Number intelligence (requires explicit approval). It also requires a verified official NCA number-allocation source before any prefix data is imported.

---

## Phase 3 record

- **Phase / status / date:** Phase 3 Number intelligence / COMPLETE / 2026-12-12. Authorized by the user's "phase 3" message.
- **Scope and acceptance criteria:** parsing, source-backed prefix import, provider abstraction disabled for privileged operations, lookup DTOs and rate limits. Acceptance: local/international equivalent; malformed/non-GH rejected; unknown prefix handled; current carrier never guessed; no bulk enumeration; Swagger examples.

### Official source verification
- **Source used:** NCA, "Presentation of national ITU-T E.164 numbering plan for country code +233 - Ghana", https://www.nca.org.gh/wp-content/uploads/2021/11/NUMBERING-PLAN-FOR-GHANA.pdf, downloaded 2026-12-12 from nca.org.gh (the regulator's own domain), 10 pages, SHA-256 `8b081d3465d27f5ded01809346af48e1a46ab7e96d4e5d44fc1662384e5eb7a1`. Read in full, not from a summary.
- **Imported:** only section 1.1 mobile NDC rows that name an assignee: 20 and 50 Ghana Telecom; 23 GLO Mobile Ghana; 24, 54 and 55 MTN Ghana; 26 and 56 Airtel Ghana Ltd; 27 and 57 Millicom Ghana Ltd.; 28 Kasapa Telecoms Ltd; 29 National Security. Names exactly as published.
- **Not imported:** 21, 22, 25 (mobile broadband), 51, 52, 53, 58 and 59, because the source names no assignee (lookups return UNKNOWN); fixed-line area codes 30-39 and their blocks, because they map to service areas and TraceGH must not infer location from digits; special numbering resources (07, 08, 09, short codes).
- **Cross-check:** ITU Operational Bulletin No. 1349 (15.IX.2026), Ghana notice: assigns fixed-line blocks only (MTN, NDC 30-39), so no imported row changes. Wikipedia and other secondary lists (which show, for example, 059 as MTN) were not used as sources.
- Unit test pins the committed dataset to exactly these 12 rows and the source hash.

### Acceptance result
| Criterion | Result |
|---|---|
| Local/international equivalent | PASS: `0240000001`, `+233240000001`, `233 24 000 0001`, `00233240000001`, dashed and `(0)` forms give identical results (unit and integration) |
| Malformed/non-GH rejected | PASS: 400 `INVALID_PHONE_NUMBER` with reason `NOT_GHANA` (UK, US, Nigeria), `MALFORMED` (letters, extensions, symbols, empty, over 32 characters) or `INVALID_LENGTH` (national number not 9 digits); the input is not echoed back |
| Unknown prefix handled | PASS: 059, 053 and fixed-line 030 return `allocationStatus: UNKNOWN`, `originalProvider: null`; before any import, `datasetVersion: null`; a prefix dropped from a newer snapshot returns UNKNOWN, not stale data |
| Current carrier never guessed | PASS: `currentProvider` is always null with status `UNAVAILABLE`; exact response key list asserted (no identity, location, region or area fields); the carrier seam has one disabled implementation and no enable switch |
| No bulk enumeration | PASS: one number per request (arrays and extra fields 400); per-account limits per minute and per day, malformed attempts counted, 429 with Retry-After, other accounts unaffected; no list, search or export of numbers; history opt-in and masked |
| Swagger examples | PASS: lookup, providers and history documented with 200/400/401/403/429; examples use the fictional `024 000 0000` / `+233240000000` or masked `+233 24 *** **00`; e2e test asserts no other number appears in the document |

### Changed files
- **New, API:** `apps/api/prisma/allocations/nca-numbering-plan-2021-11.json`; `apps/api/src/numbers/`: `allocation-dataset.ts` (schema, loader, transactional idempotent importer), `import-allocations.cli.ts`, `allocation.service.ts` (longest-prefix match, dataset version, providers), `current-carrier.provider.ts` (disabled seam), `report-signal.service.ts`, `lookup-history.service.ts`, `lookup-rate-limit.guard.ts`, `numbers.service.ts`, `numbers.controller.ts`, `lookups.controller.ts`, `numbers.module.ts`, `dto/numbers.dto.ts`, `numbers.spec.ts`; `apps/api/test/numbers.integration-spec.ts`
- **New, shared:** `packages/validators/src/phone.ts` (+`phone.test.ts`)
- **Modified:** `packages/constants/src/index.ts` (Ghana numbering facts, rejection reasons, proposed lookup limits, report labels and threshold, disclaimers, `INVALID_PHONE_NUMBER`); `packages/types/src/index.ts` (lookup, allocation, provider and history DTOs); `packages/validators/src/index.ts` and `package.json` (`libphonenumber-js` 1.13.18, `@tracegh/types`); `apps/api/src/app.module.ts`; `apps/api/src/config/env.ts` (`LOOKUP_RATE_LIMIT_PER_MINUTE`, `LOOKUP_RATE_LIMIT_PER_DAY`); `apps/api/.env.example`; `apps/api/package.json` (`db:import-allocations`); `apps/api/src/prisma/seed.ts` (comment); `apps/api/test/app.e2e-spec.ts` (Swagger test); `pnpm-lock.yaml`; `README.md`; this file

### Migrations
None. The Phase 2 schema (`network_providers`, `number_prefixes` with prefix CHECK and `unique(prefix, effectiveFrom)`, `lookup_history`, `fraud_reports.numberKey`) already covered Phase 3. Data enters through `db:import-allocations`, not a migration.

### Commands executed and exit codes (final run, repository root)
| Command | Exit | Result |
|---|---|---|
| `pnpm format:check` | 0 | First run failed on 6 new files (line wrapping); fixed with Prettier on those files only |
| `pnpm lint` | 0 | First run: 5 errors (unused parameter, 3 untyped test calls, redundant `String()`); fixed |
| `pnpm typecheck` | 0 | One intermediate error after the lint fix (spec called the narrowed method with an argument); fixed by typing through the interface |
| `pnpm test` | 0 | **101 passed**: constants 3, validators 31 (+10 phone), web 1, API 66 (+8 numbers unit, +1 Swagger e2e) |
| `DATABASE_URL=… pnpm test:integration` | 0 | **57 passed** (+17 numbers: import, equivalence, unknown, field list, rejection, bulk, auth/CSRF, report signal, providers, history opt-in/masking/ownership/cursor/retention/export, longest prefix and snapshot versioning, per-minute and per-day limits); temporary databases left: 0. One earlier run failed on a test bug (regex matched "location" inside `allocationStatus`); replaced with an exact key-list assertion |
| `pnpm build` | 0 | |
| `pnpm install --frozen-lockfile` | 0 | Lockfile consistent after adding `libphonenumber-js` |
| Import CLI against the disposable DB: twice, then with an invalid file | 0, 0, 1 | "7 providers, 12 prefixes, 0 earlier allocations closed" both times; invalid file rejected with field-level messages |
| Built API HTTP smoke (port 4100, disposable DB) | n/a | Anonymous lookup 401; `+233 24 000 0001` → MTN Ghana, current carrier null, NO_REPORTS, NCA-NNP-2021-11; 059 → UNKNOWN; UK → 400 NOT_GHANA; history shows masked entry only; limit 5/min → 429 with `Retry-After: 60`; providers list; Swagger has the 3 new paths; API log (38 lines): 0 number matches, 0 secret/token matches |

Integration tests and the smoke test ran on the disposable PostgreSQL 18 cluster (port 55432), now stopped. The owner's `tracegh` database on port 5432 was not touched in this phase; the dataset has not been imported there.

### Skipped checks and reasons
- **Docker Compose / GitHub CI:** still not run (Docker not installed; the repository now exists but has no commits or remote). CI needs no change for this phase.
- **Fresh-copy install:** replaced by an in-place `pnpm install --frozen-lockfile` (exit 0); the only dependency change is one exact-pinned package.
- **Web UI:** none in this phase; frontend work waits for the Phase 4 design gate.

### Security/privacy checks
No raw numbers stored: history keeps `+233 24 *** **NN` only, and fraud-report keys are HMAC-SHA256 with `NUMBER_HMAC_KEY` (separate from JWT secrets, validated distinct). Lookups are not audited or logged, so submitted numbers appear nowhere server-side unless the user opts into masked history. History is owner-scoped, including cursors (another user's cursor returns 400), retained 7 days (purged on every read and write) and included masked in the account export. Report signal counts APPROVED reports only and returns no reporter or report text. Responses are `Cache-Control: no-store`. Every lookup response carries fixed disclaimers (original allocation is not current carrier; names may have changed; no identity or location; reports are allegations).

### Decisions and deviations (for review)
1. **Dataset scope:** only mobile codes with a named assignee in the official NCA PDF. 059, 053 and others return UNKNOWN even where secondary sources name an operator. A newer official NCA source would be imported as a new dataset version.
2. **Operator names as published** (Ghana Telecom, Millicom Ghana Ltd., Kasapa Telecoms Ltd, etc.), not current brand names; renaming without an official source would be fabrication. A disclaimer says names may have changed.
3. **NDC 29, "National Security",** is included because the NCA publishes it. Say if you want it excluded.
4. **effectiveFrom = 2021-11-01**, the NCA publication month (from the upload path); the source gives no assignment dates.
5. **Fixed-line area codes excluded** so no response can imply a region.
6. **History opt-in is per lookup** (`saveToHistory`, default false), which needs no schema change; a saved account-level preference can come with the UI.
7. **PROPOSED values:** 10 lookups per minute and 100 per day per account; LIMITED_REPORTS for 1-2 approved reports, MULTIPLE_MODERATED_REPORTS from 3. Review before real use.
8. **Format validity** comes from `libphonenumber-js` metadata (Google's), separate from NCA allocation; for example `059 000 0001` is reported as an invalid pattern though 9 digits long. Neither means the number is or isn't in service.
9. **Rate-limit storage is in memory** (single instance, as in Phase 2); limits reset on restart.
10. **Endpoint changes from the API table:** none. Routes match IMPLEMENTATION.md §4.

### Blockers / decisions requiring approval
- No blockers for Phase 3.
- Decisions 1-3 and 7 above need your review.
- Carried over: Docker not installed; git commit/push need your authorization; email delivery decision (Phase 2); `JWT_SECRET`/`REFRESH_SECRET` empty in `apps/api/.env`; to use lookups locally, set `NUMBER_HMAC_KEY` and run `pnpm --filter @tracegh/api db:import-allocations` against your database.

### User approval (actual message/date)
"phase 4" (2026-12-12). Decisions 1-3 and 7 were not explicitly answered and stay open as proposals.

### Next eligible phase
Phase 4, Design gate and system (requires explicit approval). Per AGENTS.md it starts with a Claude Design brief from DESIGN.md; you generate and supply all screens; frontend integration stays blocked until you approve the exports.

---

## Phase 4 record

- **Phase / status / date:** Phase 4 Design gate and system / COMPLETE (awaiting approval) / 2026-12-12. Design gate approved; design system implemented and verified.
- **Scope and acceptance criteria:** write the complete Claude Design brief from DESIGN.md; the project owner generates and supplies all screen exports; the agent reviews desktop/mobile, both themes and all states; record approval and export paths; only then implement tokens, reusable primitives and the app shell. Acceptance: approved screen inventory, visual comparison, keyboard navigation, responsive layout, theme persistence. Without exports the phase stays BLOCKED (IMPLEMENTATION.md §6).

### Done in this step
- `docs/design/CLAUDE_DESIGN_BRIEF.md` (new): product truths, visual direction from `design-reference.jpeg`, tokens, layout/responsive rules, real API content (lookup fields, verbatim disclaimers, labels, statuses, limits), 23-screen inventory with content and states in 4 batches, components, required outputs, export folder layout and naming, review checklist.
- `docs/design/README.md`: points to the brief.
- Claude Design was **not** invoked by the agent; the owner runs it.

### Export reviews
- 2026-12-12: Overview (screen 05) supplied as HTML at `docs/design/exports/Overview/`. Review in `docs/design/reviews/overview.md`: direction good and close to the reference, all token pairs meet WCAG AA, no horizontal overflow at 390px. Five fixes requested (truncated KPI labels, map label collisions and mobile legend, clipped right rail, awkward wrapping, remove IP-derived sign-in location). Revision 2 (`TraceGH Overview (standalone).html`) fixes all five items plus both minor ones; only small label nits remain, to be handled during implementation. Overview accepted as the reference for the other screens.
- 2026-12-12: Phone lookup + lookup results (screens 06, 07) supplied as one HTML at `docs/design/exports/phonelookup/`. Review in `docs/design/reviews/phone-lookup.md`: accepted; all 14 states present, disclaimers verbatim, no map/location. Three implementation notes; two owner decisions (masked vs full number in result headline; red colour for 'Multiple moderated reports'). Owner decided 2026-12-12: national format as headline with mask only in 'Saved to history as …'; amber plus icon for both report-signal labels (red only for errors/destructive actions). Owner also chose to finish all 23 designs before any frontend implementation.
- 2026-12-12: Owner decided that the agent designs the remaining 20 screens itself from the approved exports' tokens, and approves each one; no further Claude Design exports are expected. Screens and status table: `docs/design/screens/` (README.md). 01 landing: approved. 02 login: approved. 03 register: approved. 04 account-recovery: approved (owner accepted proposals: 30 min reset / 24 h verify links, password change signs out other sessions and ends their shares, reporting and sharing need a verified email). 08 live-tracking: approved. 09 share-location: approved (owner chose not to reveal whether an email has an account: the viewer's name appears only after they accept; invalid or own email is the only input error). 10 viewer-invitation: approved. 11 location-history: approved (shows only the owner's own trails; trails shared with you are visible only during the session, in Live Tracking). 12 devices: approved (owner accepted: enrollment codes last 10 minutes and work once, a code only works on a device already signed in to the same account, device names up to 40 characters). 13 lost-device: approved (includes Microsoft Find my device; no police or network numbers until verified). 14 scam-checker: approved (owner accepted: checks share the lookup limits of 10/min and 100/day, categories shown as most/some/few and only with 3+ reports, reports older than 12 months stop counting, number users can dispute from this screen). 15 submit-report: approved (owner accepted: descriptions 20 to 1,000 characters, no photo or screenshot upload, one pending report per number per user). 16 my-reports: approved (owner accepted: "Not approved" instead of "Rejected", withdrawing deletes the text and also works after approval, not-approved text deleted after 30 days, one re-review request per report). 17 notifications: approved (accepted: notifications kept 30 days, declined invitations notify the sender only, opened from a header bell with no sidebar entry). 18 settings: approved (accepted: sessions show a coarse browser and OS label derived from the user agent, never IP or location; new notification preferences with sign-in alerts always on; email not changeable until email delivery exists). 19 telecom-lab: approved (accepted: up to 10 scenarios per user with at most 20 towers and 20 devices each; names or labels that look like phone numbers are rejected). 20 admin-overview: approved (admins only, not moderators; active shares shown as a single total). 21 moderation: approved (numbers in report text removed automatically before review; reason of 10–500 characters required for every decision, shown to reporters only when not approved; moderators can't review their own reports or disputes; upholding a dispute stops counting only the reports it lists; moderators and admins both use the page). 22 audit-logs: approved (API to return a masked actor ID and add action/outcome/date filters; events kept 12 months, not editable, no export; failed sign-ins show "No account" as actor; refused admin pages logged as ACCESS_DENIED). 23 system-states: approved (accepted: failed requests don't count against lookup limits; an expired session doesn't stop running shares, which continue to their end time; private data is cleared from the screen on session expiry; nothing private is cached offline).
- 2026-12-12: all 23 screens approved. Phase 4 design gate passed.

### Acceptance result
| Criterion | Result |
|---|---|
| Approved screen inventory | MET: 23 of 23 approved. Exports: `docs/design/exports/Overview/`, `docs/design/exports/phonelookup/` (screens 05–07). Agent-designed: `docs/design/screens/01–04, 08–23` |
| Visual comparison (1440/1024/768/390) | PASS: `/design-system` screenshotted by Playwright at all four widths in both themes and compared with the approved kit (`docs/design/screens/_kit`): same tokens, density, sidebar, status styles and DEMO tags. Feature screens are compared when each is built in its phase |
| Keyboard navigation | PASS: skip link first and focuses main; sidebar in order; mobile drawer and dialog trap focus, close with Escape and return focus; tabs and segmented controls work with arrow keys; labelled icon buttons; field errors linked by aria-describedby |
| Responsive layout | PASS: no horizontal overflow at 1440/1024/768/390; sidebar 220px (≥1024), 64px icon rail (768–1023), drawer (<768); desktop collapse/expand |
| Theme persistence | PASS: dark default; choice stored and kept across reloads and pages; applied by an inline head script before first paint (verified with app JavaScript blocked); invalid stored value falls back to dark |
| Accessibility scan | PASS: axe-core WCAG 2.0/2.1 A and AA, dark and light, 1440 and 390: 0 violations |

### Design system implementation (2026-12-12, after design approval)
- **Tokens:** `apps/web/src/app/globals.css`, colour values copied from the approved kit (dark default, light alternative, synthetic-simulation purple kept separate), exposed to Tailwind 4 via `@theme inline`; compact type scale (10–26px), 4–10px radii, reduced-motion rule, `scroll-padding-top` so focus is never hidden under the sticky sharing bar. Inter bundled locally (`@fontsource-variable/inter`, OFL); no font or icon CDN.
- **Theme:** `src/lib/theme.ts` (inline head script, `applyTheme`, storage key `tracegh-theme`), `components/theme/theme-toggle.tsx` (subscribes to `<html data-theme>`).
- **Primitives (`src/components/ui`, shadcn-style with cva):** Button (primary/default/ghost/danger/link; 44px touch, 40px desktop), Input, Textarea, PasswordInput, native Select, Field (label/hint/error wiring), Checkbox, Switch (Radix), Badge (+ DemoTag; warn/ok/info/error/neutral/synthetic), Banner, Card/CardHeader/Inset/KeyValueList, Skeleton, Dialog (Radix), Table (scrollable focusable region), Tabs (Radix), Segmented (native radios), KpiCard, BarList, EmptyState.
- **Map controls (`src/components/map`):** MapControls, MapLegend (closed by default under 768px), MapAttribution; map rendering itself is Phase 5.
- **Shell (`src/components/shell`):** AppShell (skip link, main landmark, rail + Radix drawer), Sidebar (approved nav order; admin section by role), PageHeader (menu, title, tools, notification bell, theme toggle), SharingBar (offline: "Reconnect to stop sharing" disabled), AuthLayout, Brand; UI state in Zustand (`src/stores/ui-store.ts`).
- **Pages:** `/design-system` (living reference, all figures synthetic and labelled), styled 404 (`not-found.tsx`), placeholder home linking to it. Feature screens are built in their own phases.
- **Tests:** Vitest + Testing Library (`src/**/*.test.ts(x)`, jsdom per file); Playwright (`apps/web/e2e`, `playwright.config.ts`) against a production build using the installed Google Chrome (`channel: 'chrome'`, no browser download). Root script `pnpm test:e2e`; CI step added after build.
- **Dependencies added (exact pins, all free/OSS):** lucide-react 1.89.0, @fontsource-variable/inter 5.3.1, clsx 2.1.1, tailwind-merge 3.7.3, class-variance-authority 0.7.1, radix-ui 1.8.4, zustand 5.1.0; dev: @testing-library/react 16.3.3, @testing-library/dom 10.4.2, @testing-library/user-event 14.6.15, jsdom 31.2.0, @vitejs/plugin-react 6.3.1, @playwright/test 1.66.0, @axe-core/playwright 4.14.1. pnpm had auto-added `minimumReleaseAgeExclude` entries for lucide-react 1.91.0 and Inter 5.3.2 (published today); I removed the exclusions and pinned the previous releases instead, so the supply-chain age policy stays intact.

### Commands executed and exit codes (final run, repository root)
| Command | Result |
|---|---|
| `pnpm format:check` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm typecheck` | exit 0 |
| `pnpm test` | exit 0: constants 3, validators 31, web 16, api 66 tests passed |
| `pnpm build` | exit 0 (web routes: `/`, `/design-system`, `/_not-found`, `/health`) |
| `pnpm --filter @tracegh/web test:e2e` | exit 0: 26 passed |
| `pnpm install --frozen-lockfile --offline` | exit 0 |

First runs failed and were fixed: strict-type errors (optional `ref`/`onClick` under `exactOptionalPropertyTypes`); lint `set-state-in-effect` in the theme toggle (rewritten with `useSyncExternalStore`); lint on two test files; e2e found real defects, all fixed: the show-password button jumped down when pressed (press effect overrode its centring transform), the mobile drawer did not return focus to the menu button, wide tables were not keyboard-scrollable, the light-theme amber badge was 4.49:1 (tint reduced to reach 4.5:1), and the Radix radio group ignored arrow keys (Segmented rebuilt on native radios).

### Skipped checks
- `pnpm test:integration`: not re-run; the API and database are unchanged in this step (last pass: 57 tests, Phase 3 / Docker verification).
- GitHub CI (including the new e2e step): not executed; the repository has no remote.

### Decisions and deviations (for review)
1. **Login and register are separate screens** (ids `login`, `register`), so the brief lists 23 screens against 22 rows in DESIGN.md.
2. **Coverage rule:** default state in all 4 combinations (1440/390 × dark/light); each extra state at least in desktop dark and mobile light; tablet 1024/768 frames only for overview, live-tracking, lookup-results and location-history. DESIGN.md asks for every state in both themes and layouts; this rule reduces the frame count. Say if you want full coverage.
3. **Overview content mapped to TraceGH:** user-scoped KPIs, "Active sharing" panel in place of the reference heat map, "Original allocation of my lookups" chart (labelled not current carrier), platform-wide moderated categories (demo), report signals donut, alerts.
4. **Satellite/terrain shown disabled** with an explanation; basemap is plain vector, not the reference's satellite imagery.
5. **Report categories in the brief are proposed** (Mobile money scam, Impersonation, Fake prize or lottery, Investment scam, Phishing SMS or link, Other); final list is set in Phase 8.
6. **Stale location threshold shown as 2 minutes** in the brief, proposed; final value set in Phase 6.
7. **Light-theme amber badge tint lowered** from 12% to 5% so 11px amber text meets 4.5:1 (axe measured 4.49:1). Colours themselves unchanged.
8. **Segmented controls use native radio inputs** instead of Radix RadioGroup (arrow keys were unreliable); same look as the designs.
9. **Selects are native** (styled), for keyboard, screen-reader and mobile-picker support.
10. **Sidebar links point to the planned routes** (`/overview`, `/lookup`, `/live`, …, `/admin/*`), which are built in later phases; until then they show the styled 404.
11. **`/design-system` reference page** ships with the app as a development reference. Say if you want it hidden from production builds.
12. **Theme stored in `localStorage`** (per device, not per account) and applied by an inline script in `<head>`. A future Content Security Policy needs a nonce or hash for that script.

### Docker Compose verification (carried over from Phase 1)
Docker 27.0.3 / Compose v2.28.1 installed by the owner. `infrastructure/docker/.env` generated (git-ignored, random password, `POSTGRES_PORT=55433` because the owner's PostgreSQL uses 5432).
| Command | Result |
|---|---|
| `pnpm db:up` | exit 0 after 18 min (image pull through Docker Desktop proxy); container `healthy`, bound to `127.0.0.1:55433` only |
| `prisma migrate deploy` (Compose DB) | exit 0, all migrations applied |
| `pnpm --filter @tracegh/api db:import-allocations` | exit 0, 7 providers, 12 prefixes |
| `pnpm test:integration` (DATABASE_URL to Compose DB) | exit 0, 5 files, 57 tests passed; 0 `tracegh_it_*` databases left |
| `pnpm db:down` | exit 0; container and network removed, volume `tracegh_tracegh-postgres` kept |

### Blockers
- None for Phase 4.
- Component sheet, token file and checklist (brief section 9) are covered by the shared kit in `docs/design/screens/_kit/` (`kit.css` tokens, shared components) and the per-screen reviews; no separate documents were produced.
- Carried over: git commit/push need authorization; email delivery decision; Phase 3 decisions 1-3 and 7.

### User approval (actual message/date)
Design gate: "approved, record phase 4 approval" (2026-12-12), after each screen was approved individually. Design system build authorised: "yes, build the design system" (2026-12-12). Completed phase approved via "phase 5" (2026-12-12).

### Next eligible phase
Phase 5, Mapping (MapLibre GL, free licensed tiles to be verified, Ghana regions, map layers), only after you approve Phase 4.

---

## Phase 5 record

- **Phase / status / date:** Phase 5 Mapping / COMPLETE (awaiting approval) / 2026-12-13.
- **Authorised by:** "phase 5" (2026-12-12), which also approved Phase 4.
- **Scope:** map adapter, Ghana boundary data, layer controls, attribution, responsive map, public-place search, fallback on tile failure. No personal locations, sharing or Overview data (Phases 6-10).
- **Housekeeping:** the "phase 5" message had also been typed into `apps/web/src/app/page.tsx` after `);`, which broke the file. That stray text was reverted (file restored to the committed version).

### Tile and boundary source verification (2026-12-12)
| Source | Terms checked | Result |
|---|---|---|
| OpenFreeMap public instance (`tiles.openfreemap.org`, styles `dark` and `positron`) | Home/FAQ, Terms of Service (updated 24 Nov 2026), Privacy Policy (updated 11 Dec 2026) | Free, no registration, API key or cookies; no view/request limits; commercial use allowed; attribution "OpenFreeMap © OpenMapTiles Data from OpenStreetMap" required; no automated bulk collection (offline downloads limited to 3,000 tiles/50 MB, which TraceGH does not do); no SLA, may be discontinued; Cloudflare CDN; access logs without IP addresses, error logs keep IP for 7 days. No billing. |
| geoBoundaries gbOpen GHA ADM1 (simplified) | Metadata API | 16 regions, OpenStreetMap-derived, licence listed as CC BY-SA 2.0 with OSM copyright as licence source; used with OSM/geoBoundaries attribution. Provenance, hash and processing: `docs/data/ghana-regions.md`. |
| Satellite / terrain | No free licensed source configured | Layers stay disabled with the reason shown. |
| Place search | No geocoding service used | Local index of the 16 regions and their capitals (no Nominatim, whose usage policy forbids autocomplete). |

### Acceptance result
| Criterion | Result | Evidence |
|---|---|---|
| Ghana extent | PASS | Opens fitted to Ghana's bounds (zoom 5.5 at 460px height); whole country visible at 1440, 900 and 390px (live screenshots); "Show all of Ghana" returns to it; panning limited to West Africa. e2e "opens on the whole of Ghana", "zoom, rotate and reset". |
| Zoom / rotate / fullscreen | PASS | Zoom buttons, keyboard rotation (Shift+arrows on the focused map) and Reset north (compass needle turns with the map), Full screen / Exit full screen via the Fullscreen API (button hidden where unsupported). e2e tests for each. Tilt disabled (2D only). |
| Layer toggle | PASS | Regions and Roads toggles in the sidebar (desktop, mobile drawer) and an in-map layers menu on tablets; state shared in the UI store; the map reports actual layer visibility, asserted in e2e. Satellite/Terrain disabled with the reason announced. |
| Fallback on tile failure | PASS | Style unreachable, style timeout (10 s) or 4 tile errors in 15 s switch to a local style with region outlines only, a "Base map unavailable" notice and Retry; Roads disabled meanwhile. Unit tests (fake map) + e2e for style down, tiles down and recovery. |
| No private location leakage | PASS | Map never calls the Geolocation API (e2e spy, and `Permissions-Policy: geolocation=()` unchanged); requests go only to the app origin and the tile host, with no coordinate query parameters (e2e + live check); tile requests carry only tile z/x/y; region data served from our origin; search runs in the browser; no service-worker cache. The map shows no person's location in this phase. |
| Attribution | PASS | OpenFreeMap, © OpenMapTiles, © OpenStreetMap contributors and geoBoundaries links on every map, also in fallback (MapLibre's own attribution control replaced by the design's). |
| Responsive | PASS | 460px map at all widths; usable height ≥320px and no page overflow at 390px (e2e); legend closed by default on phones and raised above the two-line attribution. |
| Accessibility | PASS | Map is a labelled region with keyboard instructions; search is an ARIA combobox (arrow keys, Enter, Escape); layer checkboxes have plain names with unavailable reasons as descriptions; axe WCAG 2.1 AA scan of the page including the map passes. |

### Changed files
- New: `apps/web/src/lib/map/` (`config.ts`, `places.ts`, `style.ts`, `adapter.ts`, `maplibre-loader.ts`, `map.test.ts`), `apps/web/src/components/map/` (`ghana-map.tsx`, `map-layers.tsx`, `place-search.tsx`, `map.test.tsx`), `apps/web/src/env.d.ts`, `apps/web/public/data/ghana-regions.geojson`, `apps/web/scripts/build-ghana-regions.mjs`, `apps/web/e2e/map.spec.ts`, `docs/data/ghana-regions.md`.
- Changed: `map-controls.tsx` (bearing-aware compass, full-screen state, extra slot), `map-legend.tsx` (mobile offset), `ui-store.ts` (map layers, base-map offline flag), `design-system/reference.tsx` (live map + sidebar layers), `e2e/helpers.ts` (tile service stubbed for every browser test), `playwright.config.ts` (worker cap), `apps/web/package.json`, `pnpm-lock.yaml`, `apps/web/.env.example`, `README.md`, `.prettierignore` (generated GeoJSON), `PROGRESS.md`.
- Dependencies (exact pins, all free/open source): `maplibre-gl` 6.22.0 (BSD-3-Clause), `@turf/bbox` 7.5.1 (MIT), dev `@types/geojson` 7946.0.16. No install scripts; minimum-release-age policy satisfied without exclusions.

### Migrations
None (web only).

### Commands executed and exit codes (final run, repository root, 2026-12-13)
| Command | Exit | Result |
|---|---|---|
| `pnpm install --frozen-lockfile --offline` | 0 | Lockfile up to date |
| `pnpm format:check` | 0 | Clean |
| `pnpm lint` | 0 | Clean |
| `pnpm typecheck` | 0 | Clean |
| `pnpm test` | 0 | constants 3, validators 31, web 46 (was 16), api 66 |
| `pnpm build` | 0 | MapLibre worker emitted as a same-origin static asset |
| `pnpm test:e2e` | 0 | 35 passed (26 earlier + 9 map tests) |
| Live check against OpenFreeMap (scratch script, production build) | 0 | Status ready in dark and light; roads and regions visible; only app origin + `tiles.openfreemap.org` contacted; no coordinate parameters |

### Fixes made during the phase
- Map rendered blank: MapLibre's CSS sets `position: relative` on its container, overriding `absolute inset-0`; the container now sits in its own sized wrapper.
- Ghana was cropped on wide maps: the pan limit (`maxBounds`) was too narrow, which stopped MapLibre zooming out; widened to West Africa.
- Region names appeared twice (ours and the base map's); our label layer was removed.
- Layer changes made while MapLibre was still loading were lost; the map now re-reads layers and theme once ready.
- Sidebar Roads toggle didn't know the base map was offline; the offline flag moved to the shared UI store.
- Layer checkbox names included the "Not available…" sentence; the reason is now a separate description.
- Browser test flakiness under parallel software WebGL: workers capped at 50% of CPUs, pages wait for hydration (30 s) instead of the full load event, map tests have longer timeouts, and the zoom test waits for each animation to settle. Two consecutive full runs and the final run then passed.

### Skipped checks and reasons
- `pnpm test:integration`: not re-run; the API and database are unchanged in this phase.
- GitHub CI: not executed (no remote). CI already runs the browser tests, which now stub the tile service, so CI needs no external network for maps.

### Decisions and deviations (for review)
1. **Tile provider: OpenFreeMap public instance.** Free, keyless, no cookies, commercial use allowed. It has no SLA and may be discontinued; the fallback keeps the map usable, and styles are configurable to switch to another provider or self-hosted tiles.
2. **`MAP_STYLE_URL` is split per theme** as `NEXT_PUBLIC_MAP_STYLE_URL_DARK` / `_LIGHT` (public, non-secret, https only). Defaults: OpenFreeMap `dark` and `positron`.
3. **Roads layer is now enabled** (decision deferred from the Overview review), because the free tiles include OpenStreetMap roads.
4. **Search covers regions and regional capitals only,** and a capital shows its whole region. Wider place search would need a geocoding service whose policy allows it; none is configured.
5. **Region boundaries:** geoBoundaries ADM1 (OSM-derived, share-alike). They are for orientation, not a legal boundary.
6. **Offline fallback shows outlines without names** (no font download possible offline).
7. **The map lives on `/design-system`** for now; the Overview, Live Tracking and other map screens use it when they are built.
8. **Fallback thresholds:** 10 s style timeout, 4 tile errors within 15 s.

### Blockers / decisions requiring approval
- None for Phase 5.
- Carried over: git push needs authorization (no remote); email delivery decision; Phase 3 decisions 1-3 and 7; whether to hide `/design-system` in production.

### User approval (actual message/date)
"phase 6" (2026-12-13).

### Next eligible phase
Phase 6, Sharing (device enrollment prerequisite, consent-based sessions, point ingestion, authorised socket streams, expiry and cleanup), only after you approve Phase 5.

---

## Phase 6 record

- **Status:** COMPLETE (2026-12-13). Waiting for owner approval.
- **Scope:** device enrollment prerequisite, consent-based sessions (owner consent and viewer acceptance), point ingestion, authorised Socket.IO streams, expiry and cleanup, plus browser helpers for geolocation and the live stream. Screens are built in Phase 10; lost-device incidents, device rename and recovery views are Phase 7.
- **Acceptance criteria (IMPLEMENTATION.md):** two test accounts, permission granted/denied, revoked/expired session, cross-user REST/socket denial, duplicate event, stale point, reconnect and cleanup tests; no background tracking promise.

### Acceptance result

| Criterion | Result | Evidence |
|---|---|---|
| Two test accounts | PASS | Every sharing test uses separate owner and viewer accounts (plus strangers and an admin); live smoke used two new accounts through the web proxy |
| Permission granted / denied | PASS | Session stays PENDING until owner grant and viewer accept, in either order; explicit `true` confirmations required; viewer decline ends it with `DECLINED` and no points accepted; unverified owner refused (`EMAIL_NOT_VERIFIED`); browser helper stops and clears the watch on geolocation permission denial (no fallback) |
| Revoked session | PASS | Owner stop, viewer leave and device revocation end the session at once: status/reason recorded, consent REVOKE appended, live-only points deleted, uploads refused (409, or 403 after device revocation), viewer gets `point: null` |
| Expired session | PASS | Expiry enforced on every access (location, upload, accept, list) and by the cleanup sweep; unanswered invitations expire after 15 minutes |
| Cross-user REST denial | PASS | Strangers and an ADMIN get 404 on session, location and history and never see it in their list; viewers can't upload or grant; owners can't accept; other accounts can't see, revoke or enroll someone's devices |
| Cross-user socket denial | PASS | No-cookie and foreign-Origin handshakes rejected; stranger subscribe gets `NOT_FOUND`, pending invitee `SESSION_NOT_ACTIVE`; neither receives events |
| Duplicate event | PASS | Same `clientEventId` returns `DUPLICATE`, stores one row and emits one socket event |
| Stale point | PASS | Points older than 2 minutes or captured before owner consent rejected (`LOCATION_REJECTED` STALE); future-dated and imprecise fixes rejected; latest point flagged `stale: true` after 2 minutes; browser helper never sends stale fixes |
| Reconnect | PASS | Reconnect is a new cookie-authenticated handshake plus a fresh subscription whose ack carries the authorised snapshot; after logout the old socket is dropped on the next emit and a reconnect is refused; suspended accounts stop receiving |
| Cleanup | PASS | Sweep expires due sessions, emits `session:ended` (EXPIRED), deletes history past retention and orphaned live points, removes abandoned device enrollments and disconnects stale sockets |
| No background tracking promise | PASS | `watchPosition` only while the page is open; `clearWatch` on stop, denial, session end; no service worker; README and API docs say sharing works only while TraceGH is open |

### Changed files
- **Migration:** `apps/api/prisma/migrations/20261213120000_sharing/migration.sql`; `apps/api/prisma/schema.prisma` (device enrollment-code fields; session invitee email, invitation expiry, grant time, end time and reason; `SessionEndReason` enum)
- **New, API:** `apps/api/src/sharing/` (`sharing.module.ts`, `devices.controller.ts`, `devices.service.ts`, `device-credential.ts`, `sessions.controller.ts`, `sessions.service.ts`, `points.service.ts`, `sharing-lifecycle.service.ts`, `sharing-events.ts`, `sharing.gateway.ts`, `sharing-io.adapter.ts`, `sharing-cleanup.service.ts`, `dto/sharing.dto.ts`, `sharing.spec.ts`); `apps/api/src/common/app-throttler.guard.ts`; `apps/api/test/sharing.integration-spec.ts`
- **Modified, API:** `src/app.module.ts` (module, socket-safe throttler), `src/app.setup.ts` (Socket.IO adapter), `src/auth/token.service.ts` (access-token expiry for sockets), `src/config/env.ts` (`SESSION_MAX_MINUTES`, `RETENTION_HOURS`, `SHARING_CLEANUP_INTERVAL_SECONDS`, `SHARING_MIN_POINT_INTERVAL_SECONDS`, `DATABASE_CONNECT_TIMEOUT_MS`), `src/config/env.spec.ts`, `src/prisma/prisma.service.ts` (pool connection timeout), `.env.example`, `package.json` (`@nestjs/websockets` 12.6.3, `@nestjs/platform-socket.io` 12.6.3, `socket.io` 4.8.4; dev `socket.io-client` 4.8.4), `test/schema.integration-spec.ts`
- **Shared:** `packages/constants/src/index.ts` (sharing defaults, durations, policy version, socket contract, error codes; location history default 7 days); `packages/types/src/index.ts` (device, session, location and socket DTOs); `packages/validators/src/sharing.ts` (+`sharing.test.ts`; fix checks, staleness, code format, email masking)
- **Web:** `apps/web/src/lib/sharing/` (`position-sharer.ts`, `point-uploader.ts`, `sharing-stream.ts`, `sharing.test.ts`); `apps/web/next.config.ts` (`geolocation=(self)`, `/socket.io` proxy route); `apps/web/package.json` (`socket.io-client` 4.8.4, `@tracegh/validators`)
- `pnpm-lock.yaml`, `README.md` (Location sharing section), this file

### Migrations
`20261213120000_sharing`: additive. Adds the `SessionEndReason` enum and nullable columns, backfills `inviteExpiresAt` before making it NOT NULL, and adds CHECK constraints (device label 1-40, attempts ≥ 0, pending code needs an expiry, invitation expiry within the session, normalised invitee email, ended sessions carry time and reason, only granted sessions can be ACTIVE). Applied cleanly to fresh databases by every integration run and to the smoke database.

### Commands executed and exit codes (final run, repository root, 2026-12-13)

| Command | Exit | Result |
|---|---|---|
| `pnpm install --frozen-lockfile --offline` | 0 | Lockfile up to date, passes supply-chain policy |
| `pnpm format:check` | 1, then 0 | 4 files needed Prettier; fixed |
| `pnpm lint` | 1, then 0 | 5 errors (string spread, unnecessary assertions, non-null assertion); fixed |
| `pnpm typecheck` | 0 | |
| `pnpm test` | 0 | constants 3, validators 41 (+10), web 59 (+13), API 71 (+5) |
| `pnpm build` | 0 | |
| `DATABASE_URL=… pnpm test:integration` | 0, then 1, then 0 | First run 86 passed. Rerun after later changes: 85 passed, 1 failed (OAuth account export returned 500, see Fixes). After the fix: 86 passed (+29 sharing), 0 deprecation warnings, temporary databases left: 0 |
| `pnpm test:e2e` | 0 | 35 passed (web proxy and Permissions-Policy change included) |
| Live smoke (built API + `next start`, two new accounts, scratch script) | 0 | `Permissions-Policy: geolocation=(self)`; enroll, grant, accept → ACTIVE; socket through `localhost:3000/socket.io` upgraded to WebSocket; point ACCEPTED and delivered to the viewer; owner stop → viewer got `session:ended`; location then null; foreign Origin rejected. API log (59 lines) and web log: 0 matches for coordinates, emails, cookies, passwords or secrets |

Integration and smoke tests ran on a new disposable PostgreSQL 18 cluster in the scratch folder (port 55434): the earlier scratch cluster's password was not recoverable and Docker Desktop's engine was not responding. Your own PostgreSQL service and `apps/api/.env` were not touched.

### Fixes made during the phase
- Cookie parser accepted an empty cookie name after leading spaces (found by a unit test); fixed.
- A pg driver deprecation warning (concurrent queries on one connection) came from Prisma running include reads in parallel inside nested-create and interactive transactions; the session reloads now happen after the transaction. The warning no longer appears.
- Test fixes: an out-of-order test captured a point before consent (correctly rejected as STALE); the interval test first tried to change frozen config and then used an older capture time. Both tests now use explicit times and a second API instance.
- Intermittent 500 on `POST /v1/me/export` under full-suite load: the connection pool reused the 2 s readiness timeout (`DATABASE_HEALTH_TIMEOUT_MS`) for acquiring connections, and the export's 11 parallel queries fill the 10-connection pool. A query that waited over 2 s failed. The pool now uses its own `DATABASE_CONNECT_TIMEOUT_MS` (default 10 s); the readiness probe keeps its own 2 s timer. The OAuth suite then passed 3 of 3 runs alone, and the full integration suite passed 86 of 86.
- The built API refused `NODE_ENV=production` with insecure cookies on plain-http localhost (intended safeguard); the smoke test ran in development mode.

### Skipped checks and reasons
- GitHub CI: not executed (no remote).
- Real-device geolocation: not tested on a phone. The browser helpers are covered by unit tests with a fake Geolocation API; the screens that use them arrive in Phase 10.

### Decisions and deviations (for review)
1. **Viewer invited by email, not `viewerId`** (§4 table), so the approved "don't reveal whether an account exists" rule holds: the response is identical either way, and the owner sees the viewer's name only after they accept.
2. **Endpoints beyond the §4 table:** `POST /v1/devices/enroll` (redeem a code on the new device, approved screen 12), `GET /v1/sessions/:id` (invitation screen) and the socket event `session:unsubscribe`.
3. **Device credential is an HttpOnly, SameSite=Strict cookie** (`tgh_dev`, 1 year or until revoked), never readable by page scripts. One browser holds one device credential.
4. **Sharing requires a verified email** (approved on screen 04). Google accounts are verified; password accounts can't share until email verification exists (email delivery is still undecided).
5. **History retention default 7 days** (`RETENTION_HOURS=168`) to match the approved screens; IMPLEMENTATION.md proposed 24 hours.
6. **Session maximum default 8 hours** (`SESSION_MAX_MINUTES=480`, the longest offered option); the database caps any session at 24 hours.
7. **Proposed limits:** stale after 2 minutes (settled here); points older than 2 minutes or more than 30 s in the future rejected; accuracy ≤ 5,000 m; server floor 5 s and browser throttle 10 s between points; at most 5 open invitations and 10 devices; enrollment code dies after 5 wrong attempts.
8. **One viewer per session; a viewer stopping ends the session** (`VIEWER_LEFT`).
9. **Trail after the session:** the owner keeps it until retention removes it; the viewer sees it only while the session is active (approved screen 11).
10. **Points captured before the owner's consent are rejected.**
11. **Live stream through the web proxy** (`/socket.io`, no trailing slash) so the sign-in cookie is sent and the Origin is the web app's; WebSocket upgrade verified with `next start`.
12. **In-process cleanup timer** (single API instance, no Redis); expiry is also checked on every access, so a missed sweep never extends access.
13. **Account deletion** relies on database cascades plus the re-check before every emit; no separate `session:ended` is sent to the other person.
14. **Separate pool connection timeout** `DATABASE_CONNECT_TIMEOUT_MS` (default 10,000 ms, range 1,000-60,000), apart from the readiness timeout.

### Blockers / decisions requiring approval
- None for Phase 6.
- Carried over: email delivery (now also blocks sharing for password accounts); git push (no remote); Phase 3 decisions 1-3 and 7; whether to hide `/design-system` in production.

### User approval (actual message/date)
"phase 7" (2026-12-13).

### Next eligible phase
Phase 7, Device recovery (own-device list, revoke, last seen, lost incident and safe export), only after you approve Phase 6.

---

## Phase 7 record

- **Status:** COMPLETE (2026-12-13). Waiting for owner approval.
- **Scope:** own-device list with sharing status, rename, revoke, last seen, last known location state (only from the owner's own retained data), lost-device incidents (open, notes, resolve, reopen) and a safe private export. API only; the Devices and Lost device screens (12, 13) are built in Phase 10.
- **Acceptance criteria (IMPLEMENTATION.md):** only owner sees devices; revoked device cannot upload; unavailable/expired location correctly shown; no arbitrary phone lookup for recovery.

### Acceptance result

| Criterion | Result | Evidence |
|---|---|---|
| Only owner sees devices | PASS | Device list, rename, revoke, recovery and every lost-device route return 404 for other accounts, an ADMIN included; incidents never appear in another account's list; the account export holds only the caller's devices and incidents |
| Revoked device cannot upload | PASS | Revoking ends the device's open sessions at once (consent REVOKE, viewer sees `REVOKED` with `point: null`), uploads with the old credential get 403, renaming a revoked device gets 409, and `current/seen` no longer recognises it |
| Unavailable / expired location correctly shown | PASS | Recovery returns `NONE` (never shared, or live-only point after its session ended), `AVAILABLE` (retained history point, or live point while its session is still open, with `keptUntil`), or `EXPIRED` (kept point removed by retention, with `removedAt`). Tested with a short-retention API instance |
| No arbitrary phone lookup for recovery | PASS | Incidents can only be opened for the caller's previously enrolled devices (never-enrolled devices get 409); a `phoneNumber` field is rejected (400); device names containing a phone number are rejected; recovery links point only to the official Google, Apple and Microsoft services; no wipe or lock claims |

### Changed files
- **Migration:** `apps/api/prisma/migrations/20261213180000_device_recovery/migration.sql`; `apps/api/prisma/schema.prisma` (device `platformLabel`, `lastKeptPointAt`; lost report `resolvedAt`, `resolutionNote`)
- **New, API:** `apps/api/src/lost-devices/` (`lost-devices.module.ts`, `lost-devices.controller.ts`, `lost-devices.service.ts`, `dto/lost-devices.dto.ts`); `apps/api/src/common/user-agent.ts` (+`user-agent.spec.ts`); `apps/api/test/device-recovery.integration-spec.ts`
- **Modified, API:** `src/app.module.ts`, `src/sharing/devices.controller.ts` (`POST current/seen`, `GET :id/recovery`, `PATCH :id`), `src/sharing/devices.service.ts`, `src/sharing/dto/sharing.dto.ts`, `src/sharing/points.service.ts` (records `lastKeptPointAt`), `src/sharing/sharing.module.ts`, `src/users/me.service.ts` (account export fields), `test/integration/test-client.ts` (`patch`, headers), `test/sharing.integration-spec.ts`, `test/schema.integration-spec.ts`
- **Shared:** `packages/constants/src/index.ts` (lost-device limits and statuses, official recovery links); `packages/types/src/index.ts` (device, recovery, incident and export DTOs); `packages/validators/src/sharing.ts` (+`sharing.test.ts`; `containsPhoneNumber`)
- `README.md` (Device recovery section), this file

### Migrations
`20261213180000_device_recovery`: additive. Adds nullable columns, backfills `resolvedAt` for already-resolved reports, adds CHECK constraints (platform label 1-40, notes 1-1000, resolution note 1-200, RESOLVED needs `resolvedAt`, OPEN has neither) and a partial unique index allowing one OPEN incident per device. Applied cleanly to fresh databases by every integration run; `prisma migrate diff` against the schema after `migrate deploy` showed no drift.

### Commands executed and exit codes (repository root, 2026-12-13)

| Command | Exit | Result |
|---|---|---|
| `pnpm install --frozen-lockfile --offline` | 0 | No dependency changes |
| `pnpm format:check` | 1, then 0 | 5 files needed Prettier; fixed |
| `pnpm lint` | 1, then 0 | 2 unsafe-call errors in the new integration test; fixed |
| `pnpm typecheck` | 0 | |
| `pnpm test` | 0 | constants 3, validators 43 (+2), web 59, API 74 (+3) |
| `pnpm build` | 0 | |
| `DATABASE_URL=… pnpm test:integration` | 0 | 103 passed (+16 device recovery, +1 schema), before and after the lint fix; temporary databases left: 0 |
| `prisma migrate deploy` + `prisma migrate diff --from-config-datasource --to-schema` (scratch DB) | 0 | Empty diff; scratch DB dropped |
| `pnpm test:e2e` | 0 | 35 passed |

Integration tests ran on the disposable PostgreSQL 18 cluster in the scratch folder (port 55434). Your own PostgreSQL service and `apps/api/.env` were not touched.

### Fixes made during the phase
- Test expectations: point uploads return 200, not 201; after revocation the viewer's location returns 200 with `status: REVOKED` and `point: null` (the intended Phase 6 behaviour), not an error.
- Lint: two `any` calls on response bodies in the new test; typed explicitly.

### Skipped checks and reasons
- GitHub CI: not executed (no remote).
- Screens 12 and 13 and the browser's `current/seen` call: Phase 10.
- No live smoke run this phase: no web changes, and the new routes are covered end to end by the integration suite against a real database.

### Decisions and deviations (for review)
1. **Coarse platform label** (for example "Chrome on Android") derived from the User-Agent at enrollment; the raw User-Agent is never stored.
2. **Device names containing a phone number are rejected** (9+ digit runs). Incident notes are free text and not filtered; they stay private to the owner.
3. **Last seen** is updated by `POST /v1/devices/current/seen` (device cookie), at most once a minute; uploads already update it.
4. **Recovery states AVAILABLE / NONE / EXPIRED.** A live-only point counts only while its session is still open; the device stores the time of its last kept point (`lastKeptPointAt`, no coordinates) so an expired point can be shown as removed.
5. **One open incident per device**; incidents can be opened for revoked devices (a lost phone is often revoked first) but not for devices never enrolled.
6. **Export is JSON from the API** (`POST /v1/lost-devices/:id/export`), private to the owner, `Cache-Control: no-store`, audited. Location is opt-in (`includeLocation`) and only included while still retained; it carries a disclaimer that TraceGH can't locate, lock or wipe the phone. The PDF on screen 13 will be made in the browser (print to PDF) in Phase 10.
7. **Official recovery links:** Google Find My Device, Apple Find My (iCloud) and Microsoft account devices, as on screen 13.
8. **New audit actions:** `DEVICE_RENAMED`, `LOST_DEVICE_OPENED`, `LOST_DEVICE_RESOLVED`, `LOST_DEVICE_REOPENED`, `LOST_DEVICE_EXPORTED`.

### Blockers / decisions requiring approval
- None for Phase 7.
- Carried over: email delivery (blocks sharing for password accounts); git push (no remote); Phase 3 decisions 1-3 and 7; whether to hide `/design-system` in production.

### User approval (actual message/date)
"phase 8" (2026-12-13).

### Next eligible phase
Phase 8, Fraud intelligence, only after you approve Phase 7.

---

## Phase 8 record

- **Status:** COMPLETE (2026-12-13). Waiting for owner approval.
- **Scope:** reporting, moderation of reports and disputes, reporter correction / withdrawal / one re-review, the scam check and neutral labels, regional totals with suppression, and in-app notifications (reports, disputes, sharing, sign-ins). API only; screens 14-17 and 21 are built in Phase 10.
- **Acceptance criteria (IMPLEMENTATION.md):** unreviewed reports excluded, duplicate/spam limits, moderation authorization, withdrawal/correction, no personal data in public responses; regional aggregate only with valid region data and threshold.

### Acceptance result

| Criterion | Result | Evidence |
|---|---|---|
| Unreviewed reports excluded | PASS | Only reports approved in the last 12 months, not set aside by an upheld dispute, count; pending, rejected and withdrawn never do. Tested through the scam check and the number lookup, including approvals backdated past 12 months |
| Duplicate / spam limits | PASS | One pending report per number per reporter (409 with the existing reference, plus a partial unique index); 5 reports and 3 disputes per account per day (429); one counting report per reporter, so one account can't move a label; one open dispute per number per requester; scam checks and disputes share the lookup limits; verified email required |
| Moderation authorization | PASS | USER gets 403 on every moderation route; MODERATOR and ADMIN allowed; moderators get 404 for their own reports and for disputes they raised or that cover their reports; a re-review goes to a different moderator; reasons of 10-500 characters required; each item decided once (409); decisions audited in the same transaction |
| Withdrawal / correction | PASS | Pending reports can be corrected (not the number); withdrawal works at any stage and deletes the text at once; one re-review request per not-approved report within 30 days; not-approved text hidden after 30 days and deleted by the sweep |
| No personal data in public responses | PASS | Scam check, lookup summary and region totals carry no reporter, text, reference or exact count; moderators never see reporter or requester identity; numbers in report and dispute text are replaced before storage; notifications refuse coordinate, number and email keys and were checked for coordinates, emails and raw user agents |
| Regional aggregate only with valid data and threshold | PASS | Uses only the region a reporter chose (checked against the 16 ISO 3166-2:GH codes in the API and the database); counts distinct reporters; regions under 10 are suppressed (`reportCount: null`); never inferred from a number |

### Changed files
- **Migration:** `apps/api/prisma/migrations/20261214090000_fraud_intelligence/migration.sql`; `apps/api/prisma/schema.prisma` (report reference, region, redaction count and lifecycle times, nullable text; dispute reference, number key, moderator and decision reason, `ReportDisputeItem` link table; lookup-history kind and label; notification index)
- **New, API:** `apps/api/src/reports/` (`reports.module.ts`, `reports.controller.ts`, `reports.service.ts`, `disputes.controller.ts`, `disputes.service.ts`, `moderation.controller.ts`, `moderation.service.ts`, `reports-cleanup.service.ts`, `report-input.ts`, `reference.ts`, `reports.spec.ts`, `dto/reports.dto.ts`, `dto/moderation.dto.ts`); `apps/api/src/notifications/` (`notifications.module.ts`, `notifications.controller.ts`, `notifications.service.ts`, `dto/notifications.dto.ts`); `apps/api/test/fraud.integration-spec.ts`
- **Modified, API:** `src/app.module.ts`; `src/numbers/report-signal.service.ts` (counting rule, no exact counts), `numbers.service.ts`, `numbers.module.ts`, `lookup-history.service.ts`, `dto/numbers.dto.ts`, `numbers.spec.ts`; `src/auth/auth-context.ts`, `auth/decorators/current-auth.decorator.ts`, `auth/auth.service.ts`, `auth/google/google-oauth.service.ts` (sign-in notifications); `src/sharing/sessions.service.ts`, `sharing/sharing-lifecycle.service.ts`, `sharing/sharing.spec.ts` (sharing notifications); `src/users/me.service.ts` (export); `src/config/env.ts` (`REPORTS_CLEANUP_INTERVAL_SECONDS`), `.env.example`; `test/numbers.integration-spec.ts`, `test/schema.integration-spec.ts`
- **Shared:** `packages/constants/src/index.ts` (categories, statuses, limits, regions, notification types, disclaimers); `packages/types/src/index.ts` (report, dispute, moderation, region and notification DTOs; `ReportSummaryDto` now `{ label, disputeUnderReview }`); `packages/validators/src/reports.ts` (+`reports.test.ts`; `redactPhoneNumbers`)
- `README.md` (Fraud intelligence section), this file

### Migrations
`20261214090000_fraud_intelligence`: keeps existing data. Backfills report and dispute references, maps unknown categories to OTHER, fills review and withdrawal times from `updatedAt`, moves each dispute's single report into `report_dispute_items` before dropping `report_disputes.reportId`, then adds CHECK constraints (category list, region list, text lengths, report lifecycle, dispute resolution needs time and reason, lookup-history kind and label) and partial unique indexes (one pending report per number per reporter, one open dispute per number per requester). The notification type check is `NOT VALID` so old rows are not rechecked. Tested three ways: fresh databases in every integration run; a database at the Phase 7 schema with legacy reports and a dispute (all rows migrated, references uppercase after a fix); and `prisma migrate diff` after `migrate deploy` (empty). Scratch databases dropped.

### Commands executed and exit codes (repository root, 2026-12-13)

| Command | Exit | Result |
|---|---|---|
| `pnpm install --frozen-lockfile --offline` | 0 | No dependency changes |
| `pnpm format:check` | 0, then 1, then 0 | One test file needed Prettier after the last lint fix |
| `pnpm lint` | 1, then 1, then 0 | 7 errors (unused parameter, non-null assertions), then 3 from the first fixes; fixed |
| `pnpm typecheck` | 0, then 1, then 0 | One possibly-undefined value in the new test after the lint fix; fixed |
| `pnpm test` | 0 | constants 3, validators 45 (+2), web 59, API 81 (+7) |
| `pnpm build` | 0 | |
| `DATABASE_URL=… pnpm test:integration` | 1, then 0 | First run: 120 of 121, one sharing test timed out at 30 s in a run that took 560 s (see Fixes). The sharing suite alone then passed in 25 s, and the full rerun passed 121 of 121 (+16 fraud, +2 schema) in 107 s. After the final test-only fix the fraud suite passed 16 of 16 again. Temporary databases left: 0 |
| `pnpm test:e2e` | 0 | 35 passed (no web changes) |

Integration tests ran on the disposable PostgreSQL 18 cluster in the scratch folder, moved to port 54871 because Windows refused the earlier port 55434 this session. Your own PostgreSQL service and `apps/api/.env` were not touched.

### Fixes made during the phase
- Sign-in returned 500: the notification safety filter blocked any key containing "lat", which matched `platformLabel`. It now matches whole coordinate keys only; a unit test covers both cases.
- One integration run timed out on an existing sharing test while the whole run was abnormally slow (560 s against about 60-110 s otherwise). It did not reproduce: the suite passed alone and in the full rerun. I'm recording it as a load-related flake, not a fix.
- Lint and typecheck findings in the new code (see table).

### Skipped checks and reasons
- GitHub CI: not executed (no remote).
- Screens 14-17 and 21: Phase 10.
- Notification preferences (approved on screen 18): not built; settings are Phase 10. Sign-in alerts are always on, as approved.

### Decisions and deviations (for review)
1. **Disputes are per number, not per report:** `POST /v1/disputes` instead of `POST /reports/:id/dispute` (§4 table). The person who uses a number can't see report IDs, and approved screen 21 shows one dispute covering several reports.
2. **Re-review has its own endpoint:** `POST /v1/reports/:id/review-request` (once, within 30 days, decided by a different moderator).
3. **Exact counts removed from the lookup too:** `reportSummary` is now `{ label, disputeUnderReview }` instead of `{ label, approvedReportCount }`, matching screen 14 ("exact count not shown"). This changes the Phase 3 response shape; the web app didn't use the field.
4. **One counting report per reporter.**
5. **Categories:** with 1-2 counting reports the categories are listed without proportions (as the approved design shows); proportions (most ≥ 50%, some ≥ 25%, few below) only with 3 or more.
6. **Region totals** count distinct reporters, threshold 10 (`PROPOSED_AGGREGATE_SUPPRESSION_MIN`), last 12 months; available to any signed-in user.
7. **Removed numbers** are replaced with `[number removed]`; the database allows up to 1,500 characters for text so the marker never makes a valid report fail.
8. **Proposed limits:** 5 reports and 3 disputes per day; incident dates up to 12 months back.
9. **My reports show the masked number only**, because raw numbers are never stored. The design showed the full number.
10. **Notifications:** invitations go to the invitee only when they have an account; a decline names no one (keeps the Phase 6 rule that the owner learns the viewer's name only on acceptance); the person who ends a share isn't notified; reporters whose reports are set aside by a dispute aren't notified.
11. **Disputes can't be verified:** anyone with a verified email can dispute a number; a moderator decides.
12. **New audit actions:** `REPORT_SUBMITTED`, `REPORT_CORRECTED`, `REPORT_WITHDRAWN`, `REPORT_REREVIEW_REQUESTED`, `REPORT_APPROVED`, `REPORT_REJECTED`, `DISPUTE_OPENED`, `DISPUTE_UPHELD`, `DISPUTE_DISMISSED`.
13. **Retention sweep** every `REPORTS_CLEANUP_INTERVAL_SECONDS` (default 3600) for report text and notifications; expiry is also enforced on read.

### Blockers / decisions requiring approval
- None for Phase 8.
- Carried over: email delivery (blocks reporting, disputes and sharing for password accounts); git push (no remote); Phase 3 decisions 1-3 and 7; whether to hide `/design-system` in production.

### User approval (actual message/date)
"phase 9" (2026-12-13), after the Phase 8 handoff and commit `96d8884`.

### Next eligible phase
Phase 9, Synthetic telecom lab (started 2026-12-13).

---

## Phase 9 record

### Phase / status / date
Phase 9, Synthetic telecom lab. COMPLETE, 2026-12-13. Waiting for owner approval.

### Scope and acceptance criteria
IMPLEMENTATION.md: "Build isolated seeded scenarios, fictional devices/towers, coverage circles, illustrative uncertainty and movement animation. No real numbers, tower datasets or network interfaces. Acceptance: deterministic reset, explicit simulation watermark, isolation from live records, no external calls." API contract: create/list/read/delete own scenarios under `/v1/simulation/scenarios`, validate schema, cap size, prefer local deterministic simulation over stored telemetry. Approved screen 19 limits: 10 scenarios per user, 20 towers and 20 devices each; names or labels that look like phone numbers are rejected.

| Criterion | Result | Evidence |
|---|---|---|
| Deterministic reset | PASS | Engine: same seed gives identical layouts and identical frames for all 121 ticks on a second run (`simulation.test.ts`). API: two scenarios with the same seed store identical towers/devices, equal to `generateLayout` (integration "is deterministic"). Web: after Play/Pause and Reset, device positions equal tick 0, and stepping 5 ticks reproduces the earlier tick-5 frame (`lab.test.tsx`, e2e `lab.spec.ts`). |
| Explicit simulation watermark | PASS | Every API response has `synthetic: true` and `watermark: "SYNTHETIC SIMULATION"`. Lab view: sticky striped "SYNTHETIC SIMULATION" banner, SIMULATION watermark, SYNTHETIC tag, "not to any real scale" note, legend marking coverage and uncertainty as illustrative (unit + e2e tests). |
| Isolation from live records | PASS | Creating and reading a scenario leaves devices, sessions, notifications, reports and lookup history untouched (all 0); simulation tables' only foreign keys are scenario → owner and tower/device → scenario (integration, checked in `information_schema`). Other users and admins get 404 and an empty list. Module imports no sharing/numbers/reports/lost-devices/notifications code (static test). Grid-only DB checks reject `lat`/`lng` keys and real-looking labels. |
| No external calls | PASS | Static test: no `fetch(`, `node:http(s)`, `node:net`, `node:dgram`, axios or socket.io in the simulation module or engine. E2e: the lab view makes no request outside the app's own origin during load, play, reset and step. |
| No real numbers, towers or network interfaces | PASS | Names with phone numbers rejected (400) in DTO, service and engine schema; unknown fields such as `msisdn` rejected (400); only three fictional templates; no tower dataset or telecom interface exists. |
| Coverage circles, illustrative uncertainty, movement animation | PASS | Dashed coverage circles per tower; uncertainty ellipse shrinks with more towers in range (elongated across the baseline with two towers; none outside coverage); devices walk seeded closed loops with a 15-tick trail; Play/Pause, Step, 0.5×–4× speed, confirmed Reset, tick counter and progress bar. |
| Size caps | PASS | 21 towers/devices or 601 ticks rejected; 20 × 20 accepted; 12 concurrent creates give exactly 10 × 201 and 2 × 409 (per-user row lock). |

### Changed files
- New: `packages/validators/src/simulation.ts` (+ test), `apps/api/src/simulation/` (module, controller, service, DTOs), `apps/api/prisma/migrations/20261214150000_telecom_lab/`, `apps/api/test/simulation.integration-spec.ts`, `apps/web/src/lib/simulation/playback.ts`, `apps/web/src/components/lab/` (lab map, controls, banner, preview, tests), `apps/web/src/app/design-system/lab/page.tsx`, `apps/web/e2e/lab.spec.ts`.
- Changed: `packages/constants/src/index.ts` (simulation limits, templates, speeds, watermark), `packages/types/src/index.ts` (simulation DTOs), `packages/validators/src/index.ts`, `apps/api/prisma/schema.prisma`, `apps/api/src/app.module.ts`, `apps/api/src/users/me.service.ts` (export includes scenario configuration), `apps/web/src/app/globals.css` (lab grid tokens from the approved design), `README.md`, `PROGRESS.md`.

### Migrations
`20261214150000_telecom_lab`: deletes scenario rows that break the new rules (none existed: the tables were created empty in Phase 2 and never written), adds an `(ownerId, createdAt)` index, unique labels per scenario, and CHECK constraints (name 1-40 letters/numbers/spaces, seed ≥ 0, known template and numeric ticks in the configuration, tower label `T-NN` and device label `SIM-X`, grid coordinates 0-100 with no latitude/longitude keys, coverage radius ≤ 100, 1-8 waypoints). Checked three ways: fresh databases in every integration run; `prisma migrate deploy` + `prisma migrate diff` on a scratch database (empty); a scratch database at the Phase 8 schema with one valid and one invalid scenario (valid kept, invalid and its tower removed). Scratch databases dropped; leftover test databases: 0.

### Commands executed and exit codes
| Command | Exit | Result |
|---|---|---|
| `pnpm install --frozen-lockfile --offline` | 0 | No dependency changes |
| `pnpm format:check` | 0 | After formatting new files |
| `pnpm lint` | 0 | After fixing 3 errors in new code (2 needless `Number()` calls, 1 `let`) |
| `pnpm typecheck` | 0 | |
| `pnpm test` | 0 | constants 3, validators 53 (8 new), web 63 (4 new), API 81 |
| `pnpm build` | 0 | |
| Integration (`vitest.integration.config.ts`, disposable PostgreSQL 18) | 0 | 132/132 in 133 s (11 new) |
| `playwright test` (web, built app) | 0 | 40/40 (5 new: lab journey, plus layout and axe at 1440/390 in both themes) |
| Migration checks (see above) | 0 | |

### Test results and manual verification
- Screenshot of `/design-system/lab` at 1440px (dark) compared with approved screen 19: banner, dashed lab frame, watermark, tag, legend, controls and device panel match the design's hierarchy.
- The web unit test for play/reset first timed out (5 s) when the whole workspace ran in parallel; it passed alone. Its timeout is now 30 s, like other slow jsdom tests; it then passed in the full run.
- The first e2e run failed 5 lab tests: the reference page didn't use the app shell, which sets the readiness signal the tests wait for. The page now uses the shell (as in the design). The off-origin check then flagged the page's own first load (checked before the page had an address); it now compares against the app's host after loading. 40/40 passed after both fixes.

### Skipped checks and reasons
- GitHub CI: no remote.
- Signed-in lab screen with the API (scenario list, create form, delete): Phase 10 (dashboard and screen integration), like the other screens; the API and the playback components are ready for it.

### Security/privacy checks
- No phone numbers, real coordinates, place names or tower data accepted or stored; DB constraints back this up.
- Owner-only access; admins get 404. CSRF on create and delete. Audit: `SIMULATION_SCENARIO_CREATED`, `SIMULATION_SCENARIO_DELETED` (IDs only).
- Scenarios are in the account export and are deleted with the account (cascade).

### Decisions and deviations (for owner review)
1. **Engine in `@tracegh/validators`:** the seeded generator and frame model are pure functions shared by the API (generates and stores layouts) and the browser (plays them). Placed beside the shared validation rules instead of adding a new package; it has no I/O.
2. **Layouts stored, frames computed:** towers and device paths are stored; positions per tick are computed in the browser and never stored, following "prefer local deterministic simulation rather than storing telemetry". Reset needs no server call.
3. **Three templates only**, with optional tower/device counts (1-20) and length (10-600 ticks, default 120 at 2 ticks per second). No free-form tower placement, so no one can enter real tower positions.
4. **Name rule:** letters, numbers and spaces, up to 40; any run of 9 or more digits is treated as a phone number (same rule as device names).
5. **Illustrative estimate:** weighted centre of the towers in range with an uncertainty ellipse that shrinks with more towers (60%, 35%, 20% of the mean radius for 1, 2, 3+ towers). It explains approximation; it is not a model of any real network.
6. **Reference view at `/design-system/lab`:** runs the approved example (Dense urban grid, seed 1042) locally with no API calls, inside the app shell. The signed-in `/lab` screen comes in Phase 10.

### Blockers / decisions requiring approval
- None for Phase 9.
- Carried over: email delivery (blocks reporting, disputes and sharing for password accounts); git push (no remote); Phase 3 decisions 1-3 and 7; whether to hide `/design-system` in production.

### User approval (actual message/date)
"phase 10" (2026-12-13).

### Next eligible phase
Phase 10, Dashboard/reporting, only after you approve Phase 9.

---

## Phase 10 record

### Phase / status / date
Phase 10, Dashboard/reporting. COMPLETE, 2026-12-13. Waiting for owner approval.

### Scope and acceptance criteria
IMPLEMENTATION.md: "Integrate approved design across screens, scoped metrics, charts, filters, accessible tables, safe exports and alerts. Acceptance: actual API metrics, no invented production stats, loading/empty/error states, mobile layout, visual regression against approved exports."

| Criterion | Result | Evidence |
|---|---|---|
| Approved design integrated across screens | PASS | All 23 approved screens are built: landing, sign-in, register, recover (01-04), Overview (05), Phone Lookup (06-07), Live Tracking (08), Share location (09), Invitation (10), Location history (11), Devices (12), Lost device (13), Scam checker (14), Submit report (15), My reports (16), Notifications (17), Settings (18), Telecom Lab (19), Admin overview (20), Moderation (21), Audit logs (22), system states (23: 404, 403, offline, error panels). |
| Actual API metrics, no invented stats | PASS | Overview reads `GET /v1/dashboard` (the user's own counts; platform categories hidden until 10 different reporters); Admin overview reads `GET /v1/admin/overview` (counts only). Usage per day comes from `lookup_daily_counts` (counts per user and day, no numbers). Integration tests check every figure against seeded rows, and that other users' data never appears (`dashboard.integration-spec.ts`, 9 tests). Where the API has no figure, the screen says so instead of showing a number (lookup allowance shows the proposed limits only). |
| Scoped metrics, filters, accessible tables | PASS | Query keys include scope and filters (`private`, cleared on sign-out). Audit logs: action, outcome and date filters with removable chips; tables have captions and become cards on phones; charts have screen-reader tables. |
| Safe exports and alerts | PASS | Account export downloads only after re-entering the password; lost-device export includes location only when chosen and prints from the browser. Notifications carry no locations, numbers or emails (unit test over every payload type). |
| Loading, empty and error states | PASS | Every screen has skeletons, empty states and retryable error panels; 403 shows Forbidden with the request ID; offline disables actions and the sharing bar's Stop button. |
| Mobile layout | PASS | Playwright loads all 14 signed-in screens at 390px and 1440px in both themes: no horizontal overflow, axe WCAG scan clean. |
| Visual regression against approved exports | PASS (manual) | Screenshots of each screen (`apps/web/test-results/screens/`) compared side by side with the approved designs; layout, colours and component hierarchy match. Fixes from the comparison are listed below. |

### Changed files
- API new: `apps/api/src/dashboard/` (controller, service, DTOs), `apps/api/src/admin/admin-overview.controller.ts` and `.service.ts`, `apps/api/src/common/job-status.service.ts`, `apps/api/prisma/migrations/20261215090000_dashboard/`, `apps/api/test/dashboard.integration-spec.ts`.
- API changed: `schema.prisma`, `app.module.ts`, admin audit controller and module (filters, actions list, masked actor), `audit.service.ts`, auth controller/service/DTOs and `refresh-session.service.ts` (session platform label), `roles.guard.ts` (`ACCESS_DENIED` audit), `profile.ts`, `common/user-agent.ts` (re-exports the shared helper), notifications service (preferences), numbers and lookup-history services (daily counts), reports and cleanup services, sharing controller/service/DTOs/gateway/cleanup (trail list, trail deletion), users `me` controller/service/DTOs (profile update, password change, sessions), `reports.spec.ts`, `sharing.integration-spec.ts` (2 new tests).
- Shared: `packages/types/src/index.ts` (dashboard, admin overview, preferences, trail and audit page types), `packages/validators/src/index.ts` and new `user-agent.ts`.
- Web new: `src/app/(app)/` (every signed-in screen), `src/app/(auth)/` (sign-in, register, recover), `src/components/` (auth, charts, fraud, landing, notifications, numbers, sharing, states, providers, app frame, sharing legend), `src/lib/api/`, `src/lib/auth/`, `src/lib/format.ts`, `src/lib/devices.ts`, `src/lib/queries.ts`, `src/lib/use-now.ts`, sharing hooks, `src/lib/phase10-helpers.test.ts`, `e2e/api-stub.ts`, `e2e/screens.spec.ts`.
- Web changed: `package.json` (TanStack Query 5.108.5, react-hook-form 7.93.0, @hookform/resolvers 7.0.12, zod 4.6.7, Recharts 3.11.3, react-is 19.3.1; all free and open source, exact versions, each released more than 7 days ago), `globals.css` (print rule), `layout.tsx`, `page.tsx` (landing), `not-found.tsx` (links to Overview and the home page instead of the design system), map adapter and component, page header, sidebar, button, card, theme (System option) and their tests, `ui-store.ts`.
- `pnpm-lock.yaml`, `README.md`, `PROGRESS.md`.

### Migrations
`20261215090000_dashboard`: additive only. Adds four preference columns to `users` (privacy ones default off, notification ones default on), `platformLabel` to `refresh_sessions`, and the `lookup_daily_counts` table (user, day, lookup and scam-check counts; non-negative CHECK; cascades with the user). Checked on fresh databases in every integration run, and with `prisma migrate deploy` + `prisma migrate diff` on a scratch database: empty diff. Scratch database dropped.

### Commands executed and exit codes (repository root, 2026-12-13)
| Command | Exit | Result |
|---|---|---|
| `pnpm install --frozen-lockfile` | 0 | |
| `pnpm format:check` | 0 | After formatting 4 files, then 1 more after a lint autofix |
| `pnpm lint` | 0 | After fixing 1 error in the test stub (`type` → `interface`) |
| `pnpm typecheck` | 0 | |
| `pnpm test` | 0 | constants 3, validators 53, web 72 (7 new, plus theme tests updated), API 82 |
| `pnpm build` | 0 | All routes build; the build also type-checks the test stubs |
| Integration (`vitest.integration.config.ts`, disposable PostgreSQL 18) | 0 | 143/143 in 76 s (11 new) |
| `playwright test` (web, built app) | 0 | 100/100 in 2.6 min (60 new) |
| `prisma migrate deploy` + `prisma migrate diff` (scratch DB) | 0 | Empty diff |

### Test results and manual verification
- The new browser tests found real problems, all fixed before the final run:
  - The sidebar logo link's label ("TraceGH overview") didn't contain its visible text; it now reads its visible text plus "go to Overview".
  - The active sidebar item was 4.09:1 contrast in the light theme; its tint is lighter in that theme only (now above 4.5:1). Earlier tests missed it because the reference page has no active item.
  - Recharts made the decorative charts keyboard-focusable inside `aria-hidden`; their keyboard layer is off (the screen-reader tables carry the data).
  - The Overview was 332px too wide on phones: grids without a column template grew to their widest content. They now use a single shrinkable column below the breakpoint (Admin overview too).
- From the visual comparison: the donut legend wrapped word by word in narrow cards (it now stacks by card width); daily lookups were drawn as a smoothed wave (now straight segments, so the chart doesn't suggest values between days); card header buttons squeezed titles on phones (they now wrap under the title).
- Stub data is synthetic (example.com addresses, masked numbers, no coordinates) and typed with the shared DTOs.

### Skipped checks and reasons
- GitHub CI: no remote.
- Browser tests use a stubbed API, not the live API. The API side of every screen is covered by the integration tests; a live two-account smoke test through the web proxy was last run in Phase 6.
- Real phone GPS and printing to a real printer: no device setup; covered by unit tests and the print stylesheet.
- Pixel-diff visual regression: the approved designs are HTML mock-ups with different sample data, so the comparison was done by eye from screenshots.

### Security/privacy checks
- No console logging in the web app; no coordinates in URLs or query keys; only the theme is stored in the browser; no service worker.
- Phone numbers stay in memory: "Report this number" passes the number through UI state, never the URL (browser test checks the URL).
- Admin role doesn't open private data: admin overview is counts only; audit logs show a masked actor; location trails are owner-only (trail list and deletion return 404 to others, tested).
- Role refusals on admin and moderation routes are audited as `ACCESS_DENIED`.

### Decisions and deviations (for owner review)
1. **New API endpoints for approved designs:** `GET /v1/dashboard`, `GET /v1/admin/overview`, audit filters and actions list, `PATCH /v1/me`, `POST /v1/me/password`, `POST /v1/me/sessions/sign-out-others`, `GET /v1/sessions/trails` and `DELETE /v1/sessions/:id/history` (owner only, after the session ends).
2. **Daily usage counts:** a new table stores lookup and scam-check counts per user and day, so the dashboards show real figures without keeping which numbers were checked.
3. **Lookup allowance** shows the proposed limits only; the API doesn't expose how much of the allowance is used.
4. **Share flow:** no separate "keep trail" switch after sharing; the scope choice at the start decides it (7 days when kept).
5. **Lost-device PDF** is made with the browser's print dialog ("Save as PDF").
6. **Account recovery and email verification** screens say they aren't available in this demo, because email delivery is still undecided.
7. **Device and session labels** use a coarse browser and OS label from a shared helper, moved to `@tracegh/validators` so the web and API use the same code.
8. **Theme "System" option** follows the device setting, as approved on screen 18.
9. **Landing page** has no privacy or terms links yet; those documents don't exist (Phase 12).
10. **Last cleanup time** on Admin overview is kept in memory, so it resets when the API restarts.

### Blockers / decisions requiring approval
- Carried over: email delivery (blocks reporting, disputes and sharing for password accounts, and the recovery and verification screens); git push (no remote); Phase 3 decisions 1-3 and 7; whether to hide `/design-system` in production.

### User approval (actual message/date)
"phase 11", 2026-12-13.

### Next eligible phase
Phase 11, Security/privacy, only after you approve Phase 10.

---

## Phase 11 record

### Phase / status / date
Phase 11, Security/privacy/performance. COMPLETE, 2026-12-13. Waiting for owner approval. Real-user deployment stays blocked pending a privacy review.

### Scope and acceptance criteria
IMPLEMENTATION.md: "Review threat model, retention jobs, data deletion, OAuth/cookie configuration, rate limits, authorization matrix, dependency audit, PWA cache policy and map performance. Acceptance: negative authorization suite, no sensitive logs/cache, retention verified, accessibility checks, documented unresolved risks. Real-user deployment blocked pending privacy review."

| Criterion | Result | Evidence |
|---|---|---|
| Threat model and authorization matrix | PASS | `docs/security/threat-model.md`: data held, threats and controls, the 73-route matrix, retention, cache policy, rate limits, dependency audit, unresolved risks. |
| Negative authorization suite | PASS | `apps/api/test/authorization.integration-spec.ts` (8 tests). It reads every `/v1/` route from the running router and fails if a route is added without a matrix entry. Anonymous gets 401 on all 64 non-public routes; all 39 mutating routes refuse a missing CSRF token (403); admin and moderator routes refuse lower roles (403); a stranger **and an admin** get 404 on all 23 routes that take another user's ID, with no coordinates in the body; the owner and the invited viewer still succeed; refused calls change nothing. |
| No sensitive logs | PASS | The same suite captures every API log line during the run and checks for emails, coordinates, tokens, phone digits and the number key: none found. |
| No sensitive cache | PASS | Every API response sends `Cache-Control: no-store` (checked on every route above). Browser test: no service worker, no Cache Storage, only the theme in localStorage, sign-in cookies unreadable from script, no coordinates in URLs. |
| Retention verified | PASS | `apps/api/test/retention.integration-spec.ts` (4 tests): audit events older than 365 days removed, refresh sessions removed 1 day after expiry (revoked, unexpired ones kept for reuse detection), lookup history older than 7 days removed. Earlier phases already test locations, shares, reports and lab data. |
| OAuth and cookie configuration | PASS | Production now refuses to start unless APP_ORIGIN, API_ORIGIN and the Google callback use https (unit tested). Cookies stay httpOnly, SameSite=Lax, Secure in production. |
| Rate limits | PASS | General per-IP limit is now configurable (`RATE_LIMIT_PER_MINUTE`, default 300); auth, lookup, report and share limits unchanged. |
| Dependency audit | PASS | `pnpm audit`: 1 high (effect, ReDoS, via Prisma config) and 1 low (minimatch, via Nest CLI), both build or dev tools. Fixed with two pinned overrides; now "No known vulnerabilities found". |
| Web security headers | PASS | Per-request nonce Content Security Policy from `src/proxy.ts` (no `unsafe-eval` in production, `frame-ancestors 'none'`, `object-src 'none'`). Browser test loads 9 pages, including admin, and sees no CSP violations. |
| PWA cache policy and map performance | PASS | No service worker by design (documented). Browser test: MapLibre isn't loaded on pages without a map, is loaded exactly once on the Overview, all scripts are same-origin production builds, total under 4 MB. |
| Accessibility checks | PASS | The full Playwright suite, including axe scans of every screen at 1440 and 390 in both themes, still passes with the CSP on. |
| Documented unresolved risks | PASS | Section 8 of the threat model (11 risks, below). |

### Changed files
- New: `docs/security/threat-model.md`, `apps/api/test/authorization.integration-spec.ts`, `apps/api/test/retention.integration-spec.ts`, `apps/web/src/proxy.ts`, `apps/web/src/lib/csp.ts` and `csp.test.ts`, `apps/web/src/lib/zod-config.ts`, `apps/web/e2e/security.spec.ts`, `apps/web/e2e/performance.spec.ts`.
- API changed: `app.setup.ts` (no-store on every response; Swagger switch), `app.module.ts` (general rate limit from config), `config/env.ts` and `env.spec.ts` (https in production, `RATE_LIMIT_PER_MINUTE`, Swagger off by default in production), `reports/reports-cleanup.service.ts` (also purges lookup history, audit events and expired refresh sessions), `.env.example`.
- Web changed: `src/app/layout.tsx` (theme script carries the nonce), `src/components/providers.tsx` (loads the zod setting).
- Shared: `packages/constants/src/index.ts` (audit retention 365 days, refresh-session grace 1 day).
- `pnpm-workspace.yaml` (security overrides), `pnpm-lock.yaml`, `README.md` (security notes), `PROGRESS.md`.

### Migrations
None. No schema change in this phase.

### Commands executed and exit codes (repository root, 2026-12-13)
| Command | Exit | Result |
|---|---|---|
| `pnpm audit` | 1 → 0 | 1 high, 1 low → none after overrides |
| `pnpm install --frozen-lockfile` | 0 | |
| `pnpm format:check` | 1 → 0 | 13 files reformatted with prettier |
| `pnpm lint` | 1 → 0 | 2 errors in `performance.spec.ts` fixed (needless `async`, regex → `includes`) |
| `pnpm typecheck` | 1 → 0 | 1 error in the authorization suite (Express router cast) fixed |
| `pnpm test` | 0 | constants 3, validators 53, web 75 (3 new CSP), API 84 (2 new env) |
| `pnpm build` | 0 | All pages now render per request (needed for the nonce) |
| Integration (`vitest.integration.config.ts`, disposable PostgreSQL 18) | 0 | 155/155 (12 new); the two edited suites re-run after the fixes: 12/12 |
| `playwright test` (web, built app) | 0 | 113/113 in 3.7 min (13 new); security and performance specs re-run after the fixes: 13/13 |

### Test results and manual verification
- Problems found and fixed during the phase:
  - The route inventory first counted Swagger's `/docs` routes; the matrix now covers `/v1/` only, and Swagger is off by default in production.
  - The retention test broke a database check (session expiry before creation); the test data was wrong, not the code.
  - Under the new CSP, zod's speed-up probe (`new Function`) caused eval violations on signed-in pages; zod now runs in its no-eval mode.
  - Public pages have no app shell, so the security test waits for their heading instead.
- The test database was stopped after the run.

### Skipped checks and reasons
- GitHub CI: the code is on GitHub now, but I didn't check whether the workflow ran (you stopped that check).
- External penetration test and a formal privacy review: out of scope for a POC; listed as blockers for real users.
- Real phone GPS and real hosting headers (TLS, HSTS at the edge): no device setup or host yet.

### Security/privacy checks
- Admin role doesn't override private data: proven on every ID route (404, no coordinates).
- No coordinates, emails, tokens or numbers in logs during the full authorization run.
- No offline storage of private data; API responses are never cached.

### Decisions and deviations (for owner review)
1. **Audit retention 365 days** (was 30 in the proposed constants), to match the approved screen 22 ("kept for 12 months").
2. **Expired refresh sessions deleted 1 day after expiry**; revoked but unexpired ones are kept so token reuse is still detected.
3. **Swagger off by default in production** (`SWAGGER_ENABLED=true` turns it on).
4. **https required in production** for the app, API and Google callback addresses.
5. **`Cache-Control: no-store` on every API response.**
6. **CSP allows inline styles** (`style-src 'unsafe-inline'`): MapLibre and Recharts set inline styles. Scripts stay nonce-only.
7. **zod in no-eval mode**, so the CSP needs no `unsafe-eval`.
8. **Every page renders per request** (no static pages), which the nonce requires. Slightly more server work; fine for a POC.
9. **General rate limit configurable** with `RATE_LIMIT_PER_MINUTE` (default 300 per minute per IP).
10. **Two dependency overrides** (`effect` 3.22.6, `minimatch` 11.0.10), both in build or dev tools only.

### Unresolved risks (threat model section 8)
Privacy review not done (blocks real users); registration reveals whether an email exists (409); no email delivery; rate limits are in memory (reset on restart, not shared across instances); approved reports are kept indefinitely; no multi-factor sign-in; a phone can be shared under coercion; inline styles allowed; `/design-system` is public; hosting controls unknown; no real-device testing.

### Blockers / decisions requiring approval
- Privacy review before any real users.
- Carried over: email delivery; whether to hide `/design-system` in production; Phase 3 decisions 1-3 and 7.
- Plain `git push` from this folder signs in as `benjamin-digicoast`, which can't write to the repository.

### User approval (actual message/date)
"phase 12", 2026-12-19.

### Next eligible phase
Phase 12, Release (started 2026-12-19).

---

## Phase 12 record

### Phase / status / date
Phase 12, Release. COMPLETE, 2026-12-19. Released as a **local Docker proof of concept**, not an internet deployment. Real users stay blocked pending a privacy review.

### Scope and acceptance criteria
IMPLEMENTATION.md: "Run full CI and Playwright journeys, verify Swagger, deploy only if free terms verified, document environment and rollback, backup/restore exercise, smoke test. Acceptance: reproducible setup, all mandatory checks pass, known limitations documented, user approves release. If hosting unavailable deliver local Docker POC, not a false deployment claim."

| Criterion | Result | Evidence |
|---|---|---|
| Full CI and Playwright journeys | PASS locally | Every CI step run locally on the final code: frozen install, format, lint, typecheck, unit, integration (155/155), build, Playwright (113/113). GitHub CI had never run because the workflow listened to `main` while the branch is `master`; fixed, but it only runs after the next push. |
| Swagger verified | PASS | Built API in production mode: 73 operations, all with summaries, success and error responses, typed bodies, and security markers on every non-public route. 77 of 415 schema fields lacked examples; all now have one (re-checked: 0 missing). Docs return 404 in production unless `SWAGGER_ENABLED=true`. |
| Deploy only if free terms verified | NOT DEPLOYED (as required) | No hosting accounts exist and real users are blocked pending a privacy review, so the release is the local Docker POC. `docs/release.md` section 7 lists what a hosted deployment would need. |
| Reproducible setup | PASS | `pnpm release:up` builds images from the lockfile, migrates, loads the NCA allocation snapshot, then starts the API and web app (all ports on 127.0.0.1). |
| Environment and rollback documented | PASS | `docs/release.md`: settings table, health checks, upgrade and rollback (forward-only migrations; restore the pre-upgrade backup if a release added one). |
| Backup/restore exercise | PASS | `pg_dump` of a migrated production-mode database, restored with `pg_restore --exit-on-error` into a new database: users, migrations, audit and lab counts identical; 254 = 254 constraints; `prisma migrate status` up to date; the built API signed a user in from the restored copy (200). |
| Smoke test | PASS | New `infrastructure/scripts/smoke.mjs` (14 checks through the web proxy: page + CSP, health, ready, no-store, CSRF, register, signed in, lookup, dashboard, lab scenario, admin refused, delete account, signed out). Production-mode builds: 14/14. Docker release (`http://localhost:3300`): 14/14. |
| Known limitations documented | PASS | `docs/release.md` section 8, plus the Phase 11 threat model's unresolved risks. |
| User approves release | Pending | |

### Changed files
- New: `infrastructure/docker/Dockerfile`, `.dockerignore`, `infrastructure/scripts/smoke.mjs`, `docs/release.md`.
- Changed: `infrastructure/docker/docker-compose.yml` (release profile: `migrate`, `api`, `web`), `infrastructure/docker/.env.example` (release settings), `package.json` (`release:up`, `release:down`, `release:logs`), `.github/workflows/ci.yml` (runs on `master`), `apps/api/src/config/env.ts` and `env.spec.ts` (production allows plain http only for localhost), eight API DTO files (Swagger examples only), `README.md`, `PROGRESS.md`.

### Migrations
None. The latest migration is still `20261215090000_dashboard`.

### Commands executed and exit codes (repository root)
| Command | Exit | Result |
|---|---|---|
| `pnpm install --frozen-lockfile` | 0 | |
| `pnpm format:check` | 0 | |
| `pnpm lint` | 1 → 0 | 2 `no-console` errors in the smoke script fixed |
| `pnpm typecheck` | 0 | |
| `pnpm test` | 0 | constants 3, validators 53, web 75, API 84 |
| `pnpm build` | 0 | |
| Integration (disposable PostgreSQL 18) | 0 | 155/155 |
| `playwright test` | 0 | 113/113 in 3.1 min |
| `prisma migrate deploy` (scratch DB) | 0 | 6 migrations |
| `pg_dump` / `pg_restore` | 0 / 0 | See backup row |
| `node infrastructure/scripts/smoke.mjs` (production builds) | 0 | 14/14 |
| `docker compose -p tracegh-release-test … --profile app up -d --build --wait` | 0 | Images built from the lockfile (about 18 min on a slow connection); migrate applied 6 migrations and imported NCA-NNP-2021-11 (7 providers, 12 prefixes); API and web healthy |
| `node infrastructure/scripts/smoke.mjs http://localhost:3300` (Docker) | 0 | 14/14; `/docs` 404 with Swagger off; CSP and `X-Frame-Options: DENY` present; containers run as user `node`; no secrets in logs |
| `docker compose -p tracegh-release-test … down -v` | 0 | Test project removed; dev stack untouched |

### Problems found and fixed
- CI never ran on GitHub: it was set to `main`, the branch is `master`.
- Readiness is `/v1/ready`, not `/ready`; the Docker health check was corrected before first use.
- A local release runs in production mode on `http://localhost`, which the Phase 11 https rule refused. Production now accepts plain http only for `localhost`, `127.0.0.1` and `[::1]` (browsers treat these as secure); a look-alike host such as `localhost.evil.test` is still refused (unit tested).
- Docker Desktop's engine failed twice during the phase (an API error, then a dropped connection during a slow package download); restarted by the owner.

### Skipped checks and reasons
- GitHub CI: needs a push.
- Internet deployment: no hosting; privacy review outstanding.
- Real phone GPS: no device setup.

### Decisions and deviations (for owner review)
1. **Release is local Docker only.**
2. **http allowed in production for localhost only**, so the local release can run in production mode.
3. **Images keep the whole workspace** (simple and reproducible, but about 1.3 GB each), including the Prisma CLI for migrations.
4. **Allocation data is loaded by the `migrate` step** on every start (idempotent).
5. **Swagger examples** added for every field; no behaviour change.
6. **Demo accounts are not created in the release** unless you run the documented seed command.

### Blockers / decisions requiring approval
- Privacy review before any real users; hosting accounts if an internet deployment is wanted.
- Carried over: email delivery; whether to hide `/design-system`; plain `git push` signs in as the wrong GitHub account.

### User approval (actual message/date)
"approved, release", 2026-12-19. The POC is released as a local Docker proof of concept.

Post-release (2026-12-19): started with `pnpm release:up` on ports 3000/4000; smoke test 14/14. Google sign-in settings added to `infrastructure/docker/.env` (not committed); the owner confirmed a live Google sign-in on the Docker release works.

Post-release change (2026-12-19, owner request "make the landing page more intuitive and nice, add animations or 3D"): screen 01 refreshed. New 3D hero (tilted Ghana region map drawn from the bundled geoBoundaries outline, floating example cards, pointer tilt), "How sharing works" steps, tilt cards, scroll reveals and an animated call to action. CSS and React only, no new dependencies. Copy, safeguards and claims unchanged; all example values stay labelled as examples. Motion is off for reduced-motion users and for touch tilt. Checks: format, lint, typecheck, unit (215), build, Playwright 113/113 pass; axe WCAG 2.1 AA on `/` in both themes at 1440 and 390: 0 violations, no horizontal overflow. Deviation from the approved screen 01 layout, for owner review.

Post-release change (2026-12-19, owner request "make the login and register pages match the new landing page"): the shared sign-in/register/recovery layout (screens 02–04) restyled to match: aurora background, compact 3D map, animated privacy points, form in a frosted card, bolder headings, "Back to home" link. Logo links now keep their visible text in the accessible name (axe label-content-name-mismatch fixed). Forms, validation and messages unchanged. Checks: format, lint, typecheck, unit (215), build, Playwright 113/113 pass; axe WCAG 2.1 AA on `/`, `/login`, `/register`, `/recover` in both themes at 1440 and 390: 16 scans, 0 violations, no horizontal overflow.

Post-release change (2026-12-19, owner request "make the overview page match the new landing page"): Overview (screen 05) restyled within the approved layout: welcome band with quick actions (Look up a number, Check for scam reports, Share my location), aurora background, staggered entrance, gradient KPI icon chips (`KpiCard variant="glow"`; other screens unchanged), cards with a hover glow. All figures still come from the account or moderated totals; nothing new is shown. Checks: format, lint, typecheck, unit (215), build, Playwright 113/113 pass, including axe on `/overview` in both themes at 1440 and 390.

Post-release change (2026-12-19, owner request "make the phone lookup page match the new landing page"): Phone Lookup (screens 06–07) restyled within the approved layout: search panel styled like the landing hero (pill, gradient heading, faint Ghana outline), larger result number, result and side cards with entrance animation and hover glow, check/cross chips in "What a lookup can tell you". Labels, limits, disclaimers and data unchanged. Checks: format, lint, typecheck, unit (215), build, Playwright 113/113 pass, including axe on `/lookup` in both themes at 1440 and 390 and the lookup journey. Release rebuild of the Overview change failed on a temporary npm registry outage inside Docker (exit 17); the running release is still the previous build.

### Next eligible phase
None: all phases are complete. Open items before any real users: privacy review, email delivery, hosting accounts, and whether to hide `/design-system`.

---

## Phase record template
- Phase / status / date:
- Scope and acceptance criteria:
- Changed files:
- Migrations:
- Commands executed and exit codes:
- Test results and manual verification:
- Skipped checks and reasons:
- Security/privacy checks:
- Decisions and deviations:
- Blockers:
- User approval (actual message/date):
- Next eligible phase:
