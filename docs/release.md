# TraceGH release guide

TraceGH ships as a **local Docker proof of concept**: the database, API and web app run on your
own computer, and every port is bound to `127.0.0.1`. It is **not deployed to the internet**.
Real users are blocked until a privacy review is done (see
[security/threat-model.md](security/threat-model.md), section 8).

## 1. Requirements

- Docker Desktop (or Docker Engine) with Docker Compose v2.20 or later.
- About 3 GB of free disk space for the images.
- Node.js 24 only if you want to run the smoke test from your computer.

## 2. Start the release

From the repository root:

1. Copy the settings file and fill it in:

   ```sh
   cp infrastructure/docker/.env.example infrastructure/docker/.env
   ```

   - `POSTGRES_PASSWORD`: your own value, letters and digits only (it goes inside a connection URL).
   - `JWT_SECRET`, `REFRESH_SECRET`, `NUMBER_HMAC_KEY`: three different random values of at least
     32 characters. Generate each one separately:
     `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
   - Google sign-in is optional. If you use it, set all three `GOOGLE_*` values and register
     `http://localhost:3000/api/v1/auth/google/callback` as a redirect URL in Google Cloud Console.

2. Build and start everything:

   ```sh
   pnpm release:up
   ```

   This builds the images, starts PostgreSQL, applies all database migrations and loads the
   published NCA number allocation data once (`migrate` service), then starts the API and the
   web app. The command returns when the API
   reports ready.

3. Open <http://localhost:3000>.

Stop with `pnpm release:down` (data is kept in the `tracegh-postgres` volume). Follow logs with
`pnpm release:logs`.

### Optional: demo accounts

Synthetic demo accounts (`admin@tracegh.test`, `moderator@tracegh.test`, `ama@tracegh.test`,
`kofi@tracegh.test`) can be added to a local release. The seed refuses to run in production
mode, so it is started in development mode for this one command:

```sh
docker compose -f infrastructure/docker/docker-compose.yml --env-file infrastructure/docker/.env \
  --profile app run --rm -e NODE_ENV=development -e SEED_USER_PASSWORD='<your demo password>' \
  api node dist/prisma/seed.js
```

## 3. Environment reference

The API runs with `NODE_ENV=production`. Server secrets never use the `NEXT_PUBLIC_` prefix.

| Setting | Where | Required | Purpose |
|---|---|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | docker `.env` | Yes | Database account; the API's `DATABASE_URL` is built from them |
| `JWT_SECRET`, `REFRESH_SECRET` | docker `.env` | Yes | Sign-in tokens; at least 32 characters, different from each other |
| `NUMBER_HMAC_KEY` | docker `.env` | Yes | Keys fraud reports to numbers without storing the numbers |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | docker `.env` | No (all or none) | Google sign-in |
| `WEB_PORT`, `API_PORT`, `POSTGRES_PORT` | docker `.env` | No | Ports on this machine (3000, 4000, 5432) |
| `SWAGGER_ENABLED` | docker `.env` | No | API docs at `http://localhost:4000/docs`; off by default in production |
| `APP_ORIGIN`, `API_ORIGIN` | compose file | Set for you | `http://localhost:<port>`; production mode allows plain http only for localhost |
| `API_ORIGIN` (web build argument) | Dockerfile | Set for you | Where the web app's `/api/v1` and `/socket.io` proxy sends requests (`http://api:4000`) |
| `NEXT_PUBLIC_MAP_STYLE_URL_DARK` / `_LIGHT` | build arguments | No | Map styles; default OpenFreeMap |

Other API settings (rate limits, session length, retention, cleanup intervals) keep the defaults
listed in `apps/api/.env.example`. To change one, add it to the `api` service's `environment` in
`infrastructure/docker/docker-compose.yml`.

## 4. Health checks and smoke test

- `GET /v1/health`: the API process is up.
- `GET /v1/ready`: the database answers. Docker uses this for the API's health status.

After every start or upgrade, run the smoke test against the web app:

```sh
node infrastructure/scripts/smoke.mjs http://localhost:3000
```

It creates one throwaway `@example.test` account and goes through the web app's proxy: page and
security policy, health, CSRF, register, number lookup, dashboard, a lab scenario, a refused admin
route, and account deletion. It prints PASS or FAIL per step and exits non-zero on any failure.

## 5. Backups and restore

Back up before every upgrade. With the release running:

```sh
docker compose -f infrastructure/docker/docker-compose.yml --env-file infrastructure/docker/.env \
  exec -T postgres sh -c 'pg_dump --format=custom --no-owner -U "$POSTGRES_USER" "$POSTGRES_DB"' \
  > tracegh-backup.dump
```

The backup contains personal data (accounts, reports, any kept location history). Keep it
private, store it encrypted, and delete it when no longer needed.

Restore into an empty database:

```sh
pnpm release:down
docker compose -f infrastructure/docker/docker-compose.yml --env-file infrastructure/docker/.env up -d --wait postgres
docker compose -f infrastructure/docker/docker-compose.yml --env-file infrastructure/docker/.env \
  exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" --if-exists "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose -f infrastructure/docker/docker-compose.yml --env-file infrastructure/docker/.env \
  exec -T postgres sh -c 'pg_restore --no-owner --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < tracegh-backup.dump
pnpm release:up
```

Restoring brings back data that was deleted after the backup was taken (for example, expired
locations or deleted accounts). The retention cleanup runs again within the hour, but a deleted
account comes back until it is deleted again.

## 6. Upgrade and rollback

Migrations only move forward; there are no down migrations.

**Upgrade:** take a backup, `git pull` (or check out the release tag), `pnpm release:up`, then run
the smoke test.

**Roll back:**

1. `pnpm release:down`
2. Check out the previous release commit.
3. If the newer release added a migration, restore the backup taken before the upgrade
   (section 5). If it didn't, keep the data.
4. `pnpm release:up`, then run the smoke test.

Phases 11 and 12 added no migrations, so the app can roll back to the Phase 10 commit without
restoring data. The latest migration is `20261215090000_dashboard` (Phase 10).

## 7. Hosting on the internet (not done)

No hosting was set up: there are no hosting accounts, and real users are blocked until the
privacy review. Before any hosted deployment:

- Verify the current free terms of each provider (candidates from IMPLEMENTATION.md: Vercel Hobby
  for the web app, Render free for the API, Neon or Supabase free for the database). Use no paid
  plan or billing-enabled service without approval.
- The API needs long-lived connections for live sharing (Socket.IO); check the host's sleep and
  connection limits.
- Use https for the web app, the API and the Google callback; the API refuses to start in
  production with non-local http addresses.
- Use a pooled `DATABASE_URL` plus a direct URL for migrations if the database host requires it.
- Rate limits are kept in memory: run a single API instance, or add a shared store first.
- Add Google's redirect URL for the hosted address.
- Set up encrypted automatic backups and test a restore.

## 8. Known limitations

- Local only; not deployed, and not approved for real users (privacy review outstanding).
- No email delivery: password accounts can't verify their email, so they can't share location,
  report or dispute; account recovery isn't available. Google accounts can do all of these.
- Number lookup uses public NCA allocation data: it shows the original network, not the current
  one if the number was ported, and never who owns a number.
- Live sharing needs the browser tab open; there is no native app or background location.
- The telecom lab is synthetic and illustrative only.
- Rate limits reset when the API restarts.
- `/design-system` (the component reference page) is public in the release.
- Images keep the full workspace (about 1–2 GB each), not a tuned production image.
- Not tested on real phones' GPS.

The full list of decisions and open questions is in [PROGRESS.md](../PROGRESS.md).
