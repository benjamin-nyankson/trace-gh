# TraceGH — Agent instructions
Read IMPLEMENTATION.md, DESIGN.md and PROGRESS.md before changing code. Treat these as project contracts. User commands `Start Phase 1`, `Phase N`, or `Continue` authorize only the next eligible phase. Do not skip gates or implement later phases silently. If conflicting instructions or missing prerequisites, stop and ask.

## Workflow
1. Inspect git status, existing architecture and progress; preserve user changes. Never reset, force push or delete unrelated files.
2. State phase scope and acceptance criteria. Update progress to IN_PROGRESS.
3. Implement minimal coherent changes, migrations and tests. Use strict TypeScript, no unjustified any, typed DTOs, dependency injection, thin controllers, domain services and explicit authorization.
4. Run actual commands: pnpm lint, pnpm typecheck, pnpm test, pnpm build, relevant integration/E2E tests (define scripts in phase 1). Record exit codes and failures. Do not claim tests passed if not run.
5. Update PROGRESS.md with evidence, files, decisions, blockers and next phase. Stop. Wait for explicit user approval before advancing. Failed mandatory checks mean BLOCKED or IN_PROGRESS, never COMPLETE.

## Engineering standards
Use pnpm and committed lockfile; shared types/validators without importing server code into browser. TanStack Query for server state; query keys include scope and filters, clear private cache on logout/revoke. Zustand only for UI state. Extract reusable buttons, inputs, selects, dialogs, tables, cards, charts and map controls; customize shadcn rather than duplicate markup. Use accessible labels, focus, keyboard interactions, contrast and reduced motion. No generic dashboard redesign. Swagger documents all DTOs, auth, errors and examples. Use migrations, not destructive schema resets outside disposable test DBs. Do not commit secrets, credentials, real location fixtures or personal numbers. Use synthetic fixtures.

## Non-negotiable safeguards
No covert tracking, arbitrary subscriber location, identity lookup, permission bypass, leaked data, mass enumeration or real telecom simulation inputs. Enforce consent and ownership on server and socket; admin role does not override private location permissions. No coordinates in logs, notifications, public exports or service-worker cache. Revoke/expire access immediately. No fabricated carrier, location, risk or production metrics. Moderated reports are allegations, not proof. Keep simulation isolated and clearly labeled. Never add paid dependencies or enable billing without explicit approval.

## Design gate
Before frontend integration, produce Claude Design brief using DESIGN.md, ask user to generate and supply all screens, inspect exports, and wait for explicit approval. Do not claim Claude was invoked. Phase 4 remains blocked until approved. After approval preserve reference proportions, colors and component hierarchy; document deviations and ask before major changes.

## Phase handoff format
Phase, status, implemented scope, changed files, migration status, commands and results, manual checks, blockers, decisions requiring approval, next phase. Never auto-continue. Do not commit/push/deploy unless user authorizes it. If external credentials or hosting unavailable, document exact missing prerequisite and local fallback.
