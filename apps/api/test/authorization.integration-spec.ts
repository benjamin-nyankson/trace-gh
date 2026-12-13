import { Logger, type LoggerService } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { integrationApp, prismaOf, TestClient, uniqueEmail } from './integration/test-client.js';

/**
 * Phase 11 negative authorization suite. Every HTTP route the API registers must appear in
 * ROUTES with its access rule, so a new route cannot ship unclassified. Then, for every route:
 * no sign-in is refused (401), a mutation without the CSRF header is refused (403), a role
 * route refuses lower roles (403), and every route that takes another user's resource ID
 * answers 404 to a stranger and to an admin (the admin role never overrides ownership).
 * Synthetic accounts, numbers and coordinates only.
 */

type Access = 'public' | 'user' | 'staff' | 'admin';
type Owned =
  'device' | 'session' | 'lostDevice' | 'report' | 'notification' | 'scenario' | 'refreshSession';

interface RouteRule {
  access: Access;
  /** For `:id` routes: whose resource the ID names (the stranger check uses it). */
  owned?: Owned;
  /** A valid body, so validation never answers before authorization. */
  body?: () => object;
}

const ACCRA = { latitude: 5.6037, longitude: -0.187 };
const HMAC_KEY = 'test-only-number-hmac-key-authz-0123456789abcdef';
const CHROME_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

let pointCounter = 0;
function point(): object {
  pointCounter += 1;
  return {
    ...ACCRA,
    accuracyM: 20,
    capturedAt: new Date(Date.now() + pointCounter).toISOString(),
    clientEventId: `authz-${String(Date.now())}-${String(pointCounter)}`,
  };
}

const ROUTES: Record<string, RouteRule> = {
  // Public: authentication, health.
  'GET /v1/auth/csrf': { access: 'public' },
  'POST /v1/auth/register': { access: 'public' },
  'POST /v1/auth/login': { access: 'public' },
  'POST /v1/auth/refresh': { access: 'public' },
  'POST /v1/auth/logout': { access: 'public' },
  'GET /v1/auth/google': { access: 'public' },
  'GET /v1/auth/google/callback': { access: 'public' },
  'GET /v1/health': { access: 'public' },
  'GET /v1/ready': { access: 'public' },

  // Admin only.
  'GET /v1/admin/audit': { access: 'admin' },
  'GET /v1/admin/audit/actions': { access: 'admin' },
  'GET /v1/admin/overview': { access: 'admin' },

  // Moderators and admins.
  'GET /v1/moderation/summary': { access: 'staff' },
  'GET /v1/moderation/reports': { access: 'staff' },
  'GET /v1/moderation/reports/:id': { access: 'staff' },
  'POST /v1/moderation/reports/:id/review': {
    access: 'staff',
    body: () => ({ decision: 'REJECT', reason: 'Not enough detail to review.' }),
  },
  'GET /v1/moderation/disputes': { access: 'staff' },
  'GET /v1/moderation/disputes/:id': { access: 'staff' },
  'POST /v1/moderation/disputes/:id/review': {
    access: 'staff',
    body: () => ({ decision: 'DISMISS', reason: 'Reports stand as submitted.' }),
  },

  // Any signed-in user, own data only.
  'GET /v1/dashboard': { access: 'user' },
  'GET /v1/me': { access: 'user' },
  'PATCH /v1/me': { access: 'user' },
  'POST /v1/me/password': { access: 'user' },
  'POST /v1/me/sessions/sign-out-others': { access: 'user' },
  'GET /v1/me/sessions': { access: 'user' },
  'DELETE /v1/me/sessions/:id': { access: 'user', owned: 'refreshSession' },
  'POST /v1/me/export': { access: 'user' },
  'DELETE /v1/me': { access: 'user' },
  'GET /v1/notifications': { access: 'user' },
  'POST /v1/notifications/read-all': { access: 'user' },
  'POST /v1/notifications/:id/read': { access: 'user', owned: 'notification' },
  'GET /v1/lookups': { access: 'user' },
  'DELETE /v1/lookups': { access: 'user' },
  'POST /v1/numbers/lookup': { access: 'user' },
  'GET /v1/numbers/providers': { access: 'user' },
  'POST /v1/disputes': { access: 'user' },
  'GET /v1/disputes/mine': { access: 'user' },
  'POST /v1/reports/check': { access: 'user' },
  'GET /v1/reports/regions': { access: 'user' },
  'POST /v1/reports': { access: 'user' },
  'GET /v1/reports/mine': { access: 'user' },
  'GET /v1/reports/:id': { access: 'user', owned: 'report' },
  'PATCH /v1/reports/:id': {
    access: 'user',
    owned: 'report',
    body: () => ({ category: 'IMPERSONATION' }),
  },
  'POST /v1/reports/:id/withdraw': {
    access: 'user',
    owned: 'report',
    body: () => ({ confirm: true }),
  },
  'POST /v1/reports/:id/review-request': { access: 'user', owned: 'report' },
  'POST /v1/lost-devices': { access: 'user' },
  'GET /v1/lost-devices': { access: 'user' },
  'GET /v1/lost-devices/:id': { access: 'user', owned: 'lostDevice' },
  'PATCH /v1/lost-devices/:id': {
    access: 'user',
    owned: 'lostDevice',
    body: () => ({ notes: 'Stranger edit attempt.' }),
  },
  'POST /v1/lost-devices/:id/export': {
    access: 'user',
    owned: 'lostDevice',
    body: () => ({ includeLocation: true }),
  },
  'POST /v1/devices': { access: 'user' },
  'POST /v1/devices/enroll': { access: 'user' },
  'POST /v1/devices/:id/enroll': {
    access: 'user',
    owned: 'device',
    body: () => ({ code: 'K7Q4M2' }),
  },
  'GET /v1/devices': { access: 'user' },
  'POST /v1/devices/current/seen': { access: 'user' },
  'GET /v1/devices/:id/recovery': { access: 'user', owned: 'device' },
  'PATCH /v1/devices/:id': {
    access: 'user',
    owned: 'device',
    body: () => ({ label: 'Renamed by stranger' }),
  },
  'DELETE /v1/devices/:id': { access: 'user', owned: 'device' },
  'POST /v1/sessions': { access: 'user' },
  'GET /v1/sessions': { access: 'user' },
  'GET /v1/sessions/trails': { access: 'user' },
  'GET /v1/sessions/:id': { access: 'user', owned: 'session' },
  'POST /v1/sessions/:id/accept': {
    access: 'user',
    owned: 'session',
    body: () => ({ confirmScope: true }),
  },
  'POST /v1/sessions/:id/grant': {
    access: 'user',
    owned: 'session',
    body: () => ({ confirm: true }),
  },
  'POST /v1/sessions/:id/revoke': { access: 'user', owned: 'session' },
  'GET /v1/sessions/:id/location': { access: 'user', owned: 'session' },
  'GET /v1/sessions/:id/history': { access: 'user', owned: 'session' },
  'DELETE /v1/sessions/:id/history': { access: 'user', owned: 'session' },
  'POST /v1/sessions/:id/points': { access: 'user', owned: 'session', body: point },
  'GET /v1/simulation/scenarios': { access: 'user' },
  'POST /v1/simulation/scenarios': { access: 'user' },
  'GET /v1/simulation/scenarios/:id': { access: 'user', owned: 'scenario' },
  'DELETE /v1/simulation/scenarios/:id': { access: 'user', owned: 'scenario' },
};

const MUTATING = new Set(['POST', 'PATCH', 'DELETE', 'PUT']);
/** Synthetic UUID that names nothing. */
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

function split(key: string): { method: string; path: string } {
  const [method = '', path = ''] = key.split(' ');
  return { method, path };
}

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
}

/** Every method + path the Express router serves, as `METHOD /path`. */
function registeredRoutes(app: NestExpressApplication): string[] {
  const instance = app.getHttpAdapter().getInstance() as unknown as { router: { stack: Layer[] } };
  const keys = new Set<string>();
  for (const layer of instance.router.stack) {
    if (!layer.route) continue;
    for (const [method, enabled] of Object.entries(layer.route.methods)) {
      // API routes only; /docs (Swagger, off by default in production) has no data.
      if (enabled && method !== '_all' && layer.route.path.startsWith('/v1/')) {
        keys.add(`${method.toUpperCase()} ${layer.route.path}`);
      }
    }
  }
  return [...keys].sort();
}

function send(
  client: TestClient,
  method: string,
  path: string,
  body?: object,
): ReturnType<TestClient['get']> {
  switch (method) {
    case 'GET':
      return client.get(path);
    case 'POST':
      return client.post(path, body);
    case 'PATCH':
      return client.patch(path, body);
    case 'DELETE':
      return client.delete(path, body);
    default:
      throw new Error(`unsupported method ${method}`);
  }
}

interface Account {
  client: TestClient;
  id: string;
  email: string;
}

/** Collects every message the API logs while the suite runs. */
const logged: string[] = [];
const captureLogger: LoggerService = {
  log: (m: unknown) => logged.push(String(m)),
  error: (m: unknown, ...rest: unknown[]) => logged.push([m, ...rest].map(String).join(' ')),
  warn: (m: unknown) => logged.push(String(m)),
  debug: (m: unknown) => logged.push(String(m)),
  verbose: (m: unknown) => logged.push(String(m)),
};

describe('negative authorization (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let owner: Account;
  let viewer: Account;
  let stranger: Account;
  let admin: Account;
  let moderator: Account;
  const ids = {} as Record<Owned, string>;
  /** Which account owns each fixture (the notification belongs to the invited viewer). */
  const ownerOf = {} as Record<Owned, Account>;

  async function account(role: 'USER' | 'MODERATOR' | 'ADMIN' = 'USER'): Promise<Account> {
    const client = await TestClient.create(app);
    const email = uniqueEmail('authz');
    const { id } = await client.register(email, 'Synthetic Person');
    await prisma.user.update({ where: { id }, data: { verifiedAt: new Date(), role } });
    return { client, id, email };
  }

  beforeAll(async () => {
    app = await integrationApp({
      NUMBER_HMAC_KEY: HMAC_KEY,
      RATE_LIMIT_PER_MINUTE: '10000',
      LOOKUP_RATE_LIMIT_PER_MINUTE: '1000',
      LOOKUP_RATE_LIMIT_PER_DAY: '10000',
      SHARING_CLEANUP_INTERVAL_SECONDS: '0',
      REPORTS_CLEANUP_INTERVAL_SECONDS: '0',
      SHARING_MIN_POINT_INTERVAL_SECONDS: '0',
    });
    prisma = prismaOf(app);
    Logger.overrideLogger(captureLogger);
    owner = await account();
    viewer = await account();
    stranger = await account();
    admin = await account('ADMIN');
    moderator = await account('MODERATOR');

    // Owner's enrolled device.
    const start = await owner.client.post('/v1/devices', { label: 'Synthetic phone' });
    expect(start.status).toBe(201);
    ids.device = start.body.data.device.id;
    const enrolled = await owner.client.post(
      `/v1/devices/${ids.device}/enroll`,
      { code: start.body.data.code },
      { 'User-Agent': CHROME_ANDROID },
    );
    expect(enrolled.status).toBe(200);

    // Active share with history, accepted by the viewer, with one point.
    const created = await owner.client.post('/v1/sessions', {
      deviceId: ids.device,
      viewerEmail: viewer.email,
      durationMinutes: 60,
      historyEnabled: true,
    });
    expect(created.status).toBe(201);
    ids.session = created.body.data.id;
    expect(
      (await owner.client.post(`/v1/sessions/${ids.session}/grant`, { confirm: true })).status,
    ).toBe(200);
    expect(
      (await viewer.client.post(`/v1/sessions/${ids.session}/accept`, { confirmScope: true }))
        .status,
    ).toBe(200);
    expect((await owner.client.post(`/v1/sessions/${ids.session}/points`, point())).status).toBe(
      200,
    );

    const incident = await owner.client.post('/v1/lost-devices', {
      deviceId: ids.device,
      notes: 'Synthetic incident.',
    });
    expect(incident.status).toBe(201);
    ids.lostDevice = incident.body.data.id;

    const report = await owner.client.post('/v1/reports', {
      number: '0241234567',
      category: 'MOBILE_MONEY',
      description: 'Synthetic report text that is long enough to pass validation.',
      confirm: true,
    });
    expect(report.status).toBe(201);
    ids.report = report.body.data.id;

    const scenario = await owner.client.post('/v1/simulation/scenarios', {
      name: 'Authz grid',
      template: 'DENSE_URBAN',
      seed: 7,
    });
    expect(scenario.status).toBe(201);
    ids.scenario = scenario.body.data.id;

    const sessions = await owner.client.get('/v1/me/sessions');
    expect(sessions.status).toBe(200);
    ids.refreshSession = sessions.body.data[0].id;

    const notes = await viewer.client.get('/v1/notifications');
    expect(notes.status).toBe(200);
    expect(notes.body.data.length).toBeGreaterThan(0);
    ids.notification = notes.body.data[0].id;

    for (const key of Object.keys(ids) as Owned[]) ownerOf[key] = owner;
    ownerOf.notification = viewer;
  });

  afterAll(async () => {
    Logger.overrideLogger(false);
    await app.close();
  });

  function pathFor(path: string, id = UNKNOWN_ID): string {
    return path.replace(':id', id);
  }

  it('classifies every registered route (no route ships without an access rule)', () => {
    const registered = registeredRoutes(app);
    expect(registered.length).toBeGreaterThan(60);
    expect(registered).toEqual(Object.keys(ROUTES).sort());
  });

  it('refuses every non-public route without a sign-in (401), and never caches', async () => {
    const anonymous = await TestClient.create(app);
    const failures: string[] = [];
    for (const [key, rule] of Object.entries(ROUTES)) {
      if (rule.access === 'public') continue;
      const { method, path } = split(key);
      const res = await send(anonymous, method, pathFor(path), rule.body?.());
      if (res.status !== 401 || res.body.code !== 'UNAUTHENTICATED') {
        failures.push(`${key} -> ${String(res.status)} ${String(res.body.code)}`);
      }
      if (res.headers['cache-control'] !== 'no-store') failures.push(`${key} cache`);
    }
    expect(failures).toEqual([]);
  });

  it('refuses every mutation without the CSRF header (403), even when signed in', async () => {
    const failures: string[] = [];
    for (const [key, rule] of Object.entries(ROUTES)) {
      const { method, path } = split(key);
      if (!MUTATING.has(method)) continue;
      const res = await owner.client.agent[method.toLowerCase() as 'post' | 'patch' | 'delete'](
        pathFor(path),
      )
        .set('Origin', 'http://localhost:3000')
        .send(rule.body?.() ?? {});
      if (res.status !== 403 || res.body.code !== 'CSRF_INVALID') {
        failures.push(`${key} -> ${String(res.status)} ${String(res.body.code)}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('refuses role routes to lower roles (403), whatever the ID', async () => {
    const failures: string[] = [];
    for (const [key, rule] of Object.entries(ROUTES)) {
      const { method, path } = split(key);
      const refused =
        rule.access === 'admin' ? [stranger, moderator] : rule.access === 'staff' ? [stranger] : [];
      for (const who of refused) {
        const res = await send(who.client, method, pathFor(path), rule.body?.());
        if (res.status !== 403 || res.body.code !== 'FORBIDDEN') {
          failures.push(
            `${key} as ${who === moderator ? 'moderator' : 'user'} -> ${String(res.status)}`,
          );
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("answers 404 to a stranger and to an admin for another user's resources", async () => {
    const failures: string[] = [];
    for (const [key, rule] of Object.entries(ROUTES)) {
      if (!rule.owned) continue;
      const { method, path } = split(key);
      const target = pathFor(path, ids[rule.owned]);
      for (const [label, who] of [
        ['stranger', stranger],
        ['admin', admin],
      ] as const) {
        const res = await send(who.client, method, target, rule.body?.());
        if (res.status !== 404 || res.body.code !== 'NOT_FOUND') {
          failures.push(`${key} as ${label} -> ${String(res.status)} ${String(res.body.code)}`);
        }
        expect(JSON.stringify(res.body)).not.toMatch(/latitude|longitude/);
      }
    }
    expect(failures).toEqual([]);
  });

  it('still serves the owner (the 404s above are not caused by bad IDs)', async () => {
    const failures: string[] = [];
    for (const [key, rule] of Object.entries(ROUTES)) {
      const { method, path } = split(key);
      if (!rule.owned || method !== 'GET') continue;
      const res = await ownerOf[rule.owned].client.get(pathFor(path, ids[rule.owned]));
      if (res.status !== 200) failures.push(`${key} -> ${String(res.status)}`);
    }
    expect(failures).toEqual([]);
    // The viewer may read the live location of the share they accepted; nobody else may.
    expect((await viewer.client.get(`/v1/sessions/${ids.session}/location`)).status).toBe(200);
  });

  it('keeps the stranger checks free of side effects', async () => {
    const device = await prisma.registeredDevice.findUniqueOrThrow({ where: { id: ids.device } });
    expect(device.label).toBe('Synthetic phone');
    expect(device.revokedAt).toBeNull();
    const session = await prisma.trackingSession.findUniqueOrThrow({ where: { id: ids.session } });
    expect(session.status).toBe('ACTIVE');
    const scenario = await prisma.simulationScenario.findUnique({ where: { id: ids.scenario } });
    expect(scenario).not.toBeNull();
    const report = await prisma.fraudReport.findUniqueOrThrow({ where: { id: ids.report } });
    expect(report.category).toBe('MOBILE_MONEY');
  });

  it('logs no emails, coordinates, tokens or phone numbers from any of these flows', () => {
    const all = logged.join('\n');
    for (const account of [owner, viewer, stranger, admin, moderator]) {
      expect(all).not.toContain(account.email);
    }
    expect(all).not.toMatch(/5\.6037|-0\.187|latitude|longitude/i);
    expect(all).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/); // JWTs
    expect(all).not.toMatch(/0?241234567|\+233\s?24/);
    expect(all).not.toContain(HMAC_KEY);
  });
});
