# TraceGH security and privacy review (Phase 11)

Reviewed 2026-12-13 for the proof of concept as built through Phase 10. This is an engineering
review, not a legal one: nothing here claims compliance with the Ghana Data Protection Act,
2012 (Act 843). **Real-user deployment stays blocked until a privacy and retention review by
a qualified person has approved it.**

## 1. What the system holds

| Data | Where | Who can read it |
|---|---|---|
| Account: email, display name, Argon2id password hash, role | `users` | The user; admins see role counts only |
| Sign-in sessions: refresh-token HMAC, family, coarse browser label | `refresh_sessions` | The user (Settings) |
| Location points from a consented share | `location_points` | The owner; the accepted viewer only while the share is active |
| Linked devices, lost-device incidents | `registered_devices`, `lost_device_incidents` | The owner only |
| Masked lookup history (`+233 24 *** **NN`), opt-in | `lookup_history` | The user only |
| Daily lookup counts (no numbers) | `lookup_daily_counts` | Aggregates on dashboards |
| Fraud reports keyed by HMAC of the number; text with numbers removed | `fraud_reports` | Reporter; moderators (reporter hidden) |
| Disputes, moderation decisions | `report_disputes`, `report_reviews` | Disputer; moderators (disputer hidden) |
| Notifications (no coordinates, no raw numbers) | `notifications` | The recipient |
| Audit events (actor ID, action, resource, outcome, request ID) | `audit_logs` | Admins, with masked actor IDs |
| Synthetic lab scenarios (grid positions only) | `simulation_*` | The owner |

Phone numbers are never stored in full. Lookups are not logged or audited.

## 2. Threat model

| Threat | Example | Controls in place | Residual risk |
|---|---|---|---|
| **Stalking / covert tracking** | A partner enables sharing on someone else's phone | Sharing needs a verified email, a linked device, explicit owner consent and viewer acceptance; one viewer per share; shares last at most 8 h; the owner can stop at any time and the sharing bar is always visible; revocation ends socket streams immediately; no background tracking | Someone with physical access to an unlocked phone and its signed-in browser can still start a share. The UI makes it visible, but cannot prevent it |
| **Identity or location lookup from a number** | "Where is 024…?" | The lookup returns original allocation only, with fixed disclaimers; no carrier, identity or location for any number; no provider integration | None in code; misuse of the lab is blocked by grid-only data and number-like label rejection |
| **Enumeration** | Scripted lookups across a number range; probing which emails have accounts | Per-user lookup limits (10/min, 100/day); no bulk endpoint; share invitations never reveal whether an email has an account | **Registration returns 409 for an existing email** (see §8) |
| **False or malicious reports** | Reporting a rival's number | Verified email, confirmation tick, 5 reports/day; moderation required before anything counts; neutral labels; disputes for number users; reports stop counting after 12 months; reporter identity never shown | A coordinated group of verified accounts could still push a number to "multiple moderated reports" if moderators approve |
| **Credential theft / session hijack** | Stolen cookie, password reuse | Argon2id; HttpOnly cookies (`__Host-` and Secure in production); access token 15 min; refresh rotation with reuse detection that revokes the family; password change signs out other sessions; auth endpoints 10/min/IP; Google sign-in with state, nonce and PKCE (S256) and verified email; accounts are never linked by email alone | No MFA; no breached-password check |
| **CSRF** | A malicious site posts to the API | Double-submit token on every POST/PATCH/DELETE (tested on all 39 mutating routes); SameSite cookies; CORS allows only `APP_ORIGIN` | — |
| **XSS** | Injected script reading data | React escaping; nonce-based CSP with `strict-dynamic`, no `unsafe-eval` in production, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`; sign-in cookies are HttpOnly | `style-src 'unsafe-inline'` is needed for map and chart styles (styles cannot run script) |
| **Socket leakage** | A stranger subscribes to someone's stream | Handshake requires a valid sign-in and the allowed Origin; each subscribe re-checks ownership and session status; revoke/expiry ends streams; stale sockets are disconnected by the sweep | — |
| **Broken object-level authorization** | Changing an ID in the URL | Every resource query filters by owner; strangers and admins get 404 (tested on all 23 ID routes); the admin role never grants access to private locations | — |
| **Sensitive data in logs or caches** | Coordinates in server logs; a shared computer's cache | Logs carry error names and request IDs only; every API response is `Cache-Control: no-store`; no service worker or Cache Storage; only the theme is stored in `localStorage` | Hosting-provider access logs may record URLs (no coordinates or numbers are ever in URLs) |
| **Denial of service** | Request floods | 300 requests/min/IP general limit; 100 KB body limit; per-socket limits | Limits are in memory, per instance (see §8) |
| **Supply chain** | A compromised dependency | Lockfile, exact versions, 7-day minimum release age, lifecycle scripts denied unless reviewed, `pnpm audit` clean | — |

## 3. Authorization matrix

Enforced by global guards in this order: rate limit → CSRF → authentication → role. Object
ownership is enforced in each service. The complete, machine-checked list of all 73 routes is
`ROUTES` in `apps/api/test/authorization.integration-spec.ts`; that test fails if a route is
added without a rule.

| Access | Routes | Without sign-in | Wrong role | Stranger or admin on another user's ID |
|---|---|---|---|---|
| Public (9) | `auth/*`, `health`, `ready` | Allowed (mutations still need CSRF) | — | — |
| Admin (3) | `admin/audit`, `admin/audit/actions`, `admin/overview` | 401 | 403 for users and moderators; logged as `ACCESS_DENIED` | — |
| Moderator or admin (7) | `moderation/*` | 401 | 403 for users | Moderators cannot review their own reports or disputes |
| Signed-in, own data (54) | everything else | 401 | — | **404**, including for admins (23 ID routes) |

Socket.IO: handshake 401 without a sign-in or from another Origin; subscribe answers `NOT_FOUND`
to anyone but the accepted viewer (tested in `sharing.integration-spec.ts`).

## 4. Retention

| Data | Kept | Removed by |
|---|---|---|
| Location history (opt-in) | 7 days (`RETENTION_HOURS=168`) | Sharing sweep (every 60 s) |
| Live-only points | Until the share ends | Sharing sweep |
| Unfinished device enrollments | 10 minutes | Sharing sweep |
| Masked lookup history | 7 days | Privacy sweep (hourly) and on every read/write |
| Daily lookup counts | 35 days | Privacy sweep |
| Not-approved report text | 30 days | Privacy sweep; hidden on read after 30 days |
| Withdrawn report text | Deleted at withdrawal | — |
| Notifications | 30 days | Privacy sweep; never listed after 30 days |
| Audit events | 12 months | Privacy sweep (new in Phase 11) |
| Expired sign-in sessions | 1 day after expiry (tokens last 7 days) | Privacy sweep (new in Phase 11) |
| Account and everything it owns | Until the user deletes the account | `DELETE /v1/me` (re-authentication required); audit rows keep the event with the actor removed |

Each rule is tested on both sides of its cutoff (`retention.integration-spec.ts`,
`sharing.integration-spec.ts`, `fraud.integration-spec.ts`, `device-recovery.integration-spec.ts`).

## 5. Cache and offline policy

- The API sends `Cache-Control: no-store` on every response (global middleware, checked on all
  routes by the authorization suite).
- Pages are rendered per request (needed for the CSP nonce), so no private page is cached at
  build time.
- There is no service worker and no Cache Storage. A PWA shell, if added later, must cache only
  static assets and never API responses or map views of a person's location.
- Private query data is removed from memory on sign-out and on session expiry.

## 6. Rate limits

| Limit | Value | Scope |
|---|---|---|
| General | 300/min (`RATE_LIMIT_PER_MINUTE`) | Per IP, every route |
| Register, login, refresh | 10/min (`AUTH_RATE_LIMIT_PER_MINUTE`) | Per IP |
| Number lookups and scam checks | 10/min, 100/day | Per user |
| Fraud reports / disputes | 5/day / 3/day | Per user |
| Location points | 1 per `SHARING_MIN_POINT_INTERVAL_SECONDS` | Per session |
| Request body | 100 KB | Per request |

## 7. Dependency audit

`pnpm audit` on 2026-12-13 found 1 high and 1 low advisory, both in build-time tools:

- `effect` 3.20.0 (GHSA-7589-6fvf-x4pw, ReDoS), via `@prisma/config`, pinned to 3.22.6.
- `minimatch` 11.0.9 (GHSA-3924-r96c-gp9w), via `@nestjs/cli`, pinned to 11.0.10.

Both are `overrides` in `pnpm-workspace.yaml`, and both fixed versions are older than the
7-day minimum. After the change: **no known vulnerabilities**, and Prisma validates, generates
and migrates normally.

## 8. Unresolved risks

1. **Privacy review.** No qualified review against Act 843 has taken place, so no real users
   or real location data until it has.
2. **Registration reveals existing emails (409).** This is mitigated by the 10/min auth limit.
   Fixing it properly needs email delivery (send "you already have an account" instead), which
   is still undecided.
3. **No email delivery.** Password accounts cannot verify their email, so they cannot share or
   report, and there is no password reset. Account recovery is shown as unavailable.
4. **Rate limits and job status are in memory.** They reset on restart and are per instance.
   Running more than one API instance needs a shared store such as Redis.
5. **Approved fraud reports are kept indefinitely.** They stop counting after 12 months, but
   the rows remain. A deletion period needs a product decision.
6. **No MFA and no breached-password check** for password accounts.
7. **Phone-based coercion.** Someone holding an unlocked, signed-in phone can start a share.
   The always-visible sharing bar and the 8-hour cap limit, but do not prevent, this.
8. **`style-src 'unsafe-inline'`** in the CSP, which map and chart libraries need.
9. **`/design-system` is served in production builds.** It holds no data; whether to hide it
   is still the owner's call.
10. **Hosting-level controls are not set up:** HTTPS with HSTS, backups, log retention at the
    provider and secret rotation belong to Phase 12 (Release).
11. **Real-device testing.** Browser geolocation and background behaviour have not been
    tested on real phones.
