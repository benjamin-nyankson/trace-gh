import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TEST_APP_ORIGIN } from './create-test-app.js';
import {
  integrationApp,
  PASSWORD,
  prismaOf,
  setCookies,
  TestClient,
  uniqueEmail,
} from './integration/test-client.js';

describe('email/password auth, sessions, RBAC and privacy (integration)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await integrationApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('register', () => {
    it('creates an account, signs in with HttpOnly cookies and never returns secrets', async () => {
      const client = await TestClient.create(app);
      const email = uniqueEmail('register');
      const res = await client.post('/v1/auth/register', {
        email: `  ${email.toUpperCase()} `,
        password: PASSWORD,
        displayName: '  Ama Mensah ',
      });

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        email: email.toLowerCase(),
        displayName: 'Ama Mensah',
        role: 'USER',
        verifiedAt: null,
        hasPassword: true,
        linkedProviders: [],
      });
      expect(JSON.stringify(res.body)).not.toMatch(/argon2|passwordHash/);

      const cookies = setCookies(res);
      expect(cookies.find((c) => c.startsWith('tgh_at='))).toMatch(
        /HttpOnly.*SameSite=Lax|SameSite=Lax.*HttpOnly/,
      );
      expect(cookies.find((c) => c.startsWith('tgh_rt='))).toMatch(/HttpOnly/);
      expect(cookies.find((c) => c.startsWith('tgh_rt='))).toMatch(/SameSite=Strict/);

      const me = await client.get('/v1/me');
      expect(me.status).toBe(200);
      expect(me.body.data.id).toBe(res.body.data.id);
      expect(me.headers['cache-control']).toBe('no-store');
    });

    it('rejects a duplicate email regardless of case with 409', async () => {
      const client = await TestClient.create(app);
      const { email } = await client.register();
      const other = await TestClient.create(app);
      const res = await other.post('/v1/auth/register', {
        email: email.toUpperCase(),
        password: PASSWORD,
        displayName: 'Dup',
      });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('CONFLICT');
    });

    it.each([
      [{ email: 'bad', password: PASSWORD, displayName: 'X' }],
      [{ email: uniqueEmail(), password: 'short', displayName: 'X' }],
      [{ email: uniqueEmail(), password: PASSWORD, displayName: 'X', role: 'ADMIN' }],
    ])('rejects invalid or over-posted input %#', async (body) => {
      const client = await TestClient.create(app);
      const res = await client.post('/v1/auth/register', body);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    });
  });

  describe('login', () => {
    it('signs in with correct credentials', async () => {
      const owner = await TestClient.create(app);
      const { email, id } = await owner.register();
      const client = await TestClient.create(app);
      const res = await client.post('/v1/auth/login', { email, password: PASSWORD });
      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(id);
      expect((await client.get('/v1/me')).status).toBe(200);
    });

    it('returns the same generic 401 for a wrong password and an unknown account', async () => {
      const owner = await TestClient.create(app);
      const { email } = await owner.register();
      const client = await TestClient.create(app);
      const wrong = await client.post('/v1/auth/login', { email, password: 'not the password!!' });
      const unknown = await client.post('/v1/auth/login', {
        email: uniqueEmail('nobody'),
        password: PASSWORD,
      });
      expect(wrong.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(wrong.body.message).toBe(unknown.body.message);
      expect(wrong.body.message).toBe('Invalid email or password');
    });
  });

  describe('refresh rotation and logout', () => {
    it('rotates the refresh token and revokes the whole sign-in when an old token is reused', async () => {
      const client = await TestClient.create(app);
      await client.register();
      const original = client.lastRefreshToken;
      expect(original).toBeDefined();

      const rotated = await client.post('/v1/auth/refresh');
      expect(rotated.status).toBe(200);
      expect(rotated.body.data.accessTokenExpiresAt).toBeDefined();
      expect(client.lastRefreshToken).not.toBe(original);
      expect((await client.get('/v1/me')).status).toBe(200);

      // An attacker replays the stolen, already-rotated token.
      const csrf = await request(app.getHttpServer()).get('/v1/auth/csrf');
      const token: string = csrf.body.data.csrfToken;
      const replay = await request(app.getHttpServer())
        .post('/v1/auth/refresh')
        .set('Origin', TEST_APP_ORIGIN)
        .set('Cookie', [`tgh_rt=${original ?? ''}`, `tgh_csrf=${token}`])
        .set('x-csrf-token', token);
      expect(replay.status).toBe(401);

      // The legitimate client's family is now revoked too.
      expect((await client.get('/v1/me')).status).toBe(401);
      expect((await client.post('/v1/auth/refresh')).status).toBe(401);

      const audit = await prismaOf(app).auditLog.count({
        where: { action: 'AUTH_REFRESH_REUSE_DETECTED' },
      });
      expect(audit).toBeGreaterThan(0);
    });

    it('rejects refresh without a refresh cookie', async () => {
      const client = await TestClient.create(app);
      expect((await client.post('/v1/auth/refresh')).status).toBe(401);
    });

    it('logout revokes access immediately, clears cookies and blocks refresh', async () => {
      const client = await TestClient.create(app);
      await client.register();
      const access = client.lastAccessToken;
      const refresh = client.lastRefreshToken;

      const res = await client.post('/v1/auth/logout');
      expect(res.status).toBe(204);
      expect(setCookies(res).some((c) => c.startsWith('tgh_at=;'))).toBe(true);

      // Even a copied (still unexpired) access token stops working.
      await request(app.getHttpServer())
        .get('/v1/me')
        .set('Cookie', `tgh_at=${access ?? ''}`)
        .expect(401);

      const csrf = await request(app.getHttpServer()).get('/v1/auth/csrf');
      const token: string = csrf.body.data.csrfToken;
      await request(app.getHttpServer())
        .post('/v1/auth/refresh')
        .set('Cookie', [`tgh_rt=${refresh ?? ''}`, `tgh_csrf=${token}`])
        .set('x-csrf-token', token)
        .expect(401);
    });
  });

  describe('sessions and cross-account isolation', () => {
    it('lists own sessions and refuses to revoke another account’s session (404)', async () => {
      const alice = await TestClient.create(app);
      await alice.register(uniqueEmail('alice'));
      const bob = await TestClient.create(app);
      await bob.register(uniqueEmail('bob'));

      const aliceSessions = await alice.get('/v1/me/sessions');
      expect(aliceSessions.status).toBe(200);
      expect(aliceSessions.body.data).toHaveLength(1);
      const aliceSessionId: string = aliceSessions.body.data[0].id;
      expect(aliceSessions.body.data[0].current).toBe(true);

      const attack = await bob.delete(`/v1/me/sessions/${aliceSessionId}`);
      expect(attack.status).toBe(404);
      expect((await alice.get('/v1/me')).status).toBe(200);

      const bobSessions = await bob.get('/v1/me/sessions');
      const bobIds = (bobSessions.body.data as { id: string }[]).map((s) => s.id);
      expect(bobIds).not.toContain(aliceSessionId);
    });

    it('revoking a second sign-in ends only that sign-in', async () => {
      const first = await TestClient.create(app);
      const { email } = await first.register();
      const second = await TestClient.create(app);
      await second.post('/v1/auth/login', { email, password: PASSWORD });

      const listed = await first.get('/v1/me/sessions');
      expect(listed.body.data).toHaveLength(2);
      const other = (listed.body.data as { id: string; current: boolean }[]).find(
        (s) => !s.current,
      );
      expect((await first.delete(`/v1/me/sessions/${other?.id ?? ''}`)).status).toBe(204);

      expect((await second.get('/v1/me')).status).toBe(401);
      expect((await first.get('/v1/me')).status).toBe(200);
    });

    it('rejects malformed session IDs', async () => {
      const client = await TestClient.create(app);
      await client.register();
      expect((await client.delete('/v1/me/sessions/not-a-uuid')).status).toBe(400);
    });
  });

  describe('RBAC', () => {
    it('denies the audit log to users and moderators, allows admins, using the DB role', async () => {
      const client = await TestClient.create(app);
      const { id } = await client.register();
      const prisma = prismaOf(app);

      expect((await client.get('/v1/admin/audit')).status).toBe(403);

      await prisma.user.update({ where: { id }, data: { role: 'MODERATOR' } });
      expect((await client.get('/v1/admin/audit')).status).toBe(403);

      await prisma.user.update({ where: { id }, data: { role: 'ADMIN' } });
      const allowed = await client.get('/v1/admin/audit?limit=5');
      expect(allowed.status).toBe(200);
      expect(allowed.body.data.length).toBeLessThanOrEqual(5);
      expect(allowed.body.meta).toMatchObject({ limit: 5 });
      expect(JSON.stringify(allowed.body)).not.toMatch(/latitude|longitude|tokenHash|password/i);

      // Demotion takes effect on the very next request (no stale role in the token).
      await prisma.user.update({ where: { id }, data: { role: 'USER' } });
      expect((await client.get('/v1/admin/audit')).status).toBe(403);
    });

    it('paginates with a cursor and validates the limit', async () => {
      const client = await TestClient.create(app);
      const { id } = await client.register();
      await prismaOf(app).user.update({ where: { id }, data: { role: 'ADMIN' } });

      expect((await client.get('/v1/admin/audit?limit=101')).status).toBe(400);
      const first = await client.get('/v1/admin/audit?limit=1');
      const cursor: string | null = first.body.meta.nextCursor;
      expect(cursor).toBeTruthy();
      const second = await client.get(`/v1/admin/audit?limit=1&cursor=${cursor ?? ''}`);
      expect(second.status).toBe(200);
      expect(second.body.data[0].id).not.toBe(first.body.data[0].id);
    });
  });

  describe('account status', () => {
    it('suspension blocks existing sessions immediately and prevents login', async () => {
      const client = await TestClient.create(app);
      const { id, email } = await client.register();
      await prismaOf(app).user.update({ where: { id }, data: { status: 'SUSPENDED' } });

      expect((await client.get('/v1/me')).status).toBe(401);
      const fresh = await TestClient.create(app);
      const login = await fresh.post('/v1/auth/login', { email, password: PASSWORD });
      expect(login.status).toBe(403);
    });
  });

  describe('privacy: export and deletion', () => {
    it('requires password reauthentication to export and returns only own data', async () => {
      const client = await TestClient.create(app);
      const { email } = await client.register();

      const denied = await client.post('/v1/me/export', { password: 'not the password!!' });
      expect(denied.status).toBe(403);
      expect(denied.body.code).toBe('REAUTHENTICATION_REQUIRED');
      expect((await client.post('/v1/me/export', {})).status).toBe(403);

      const res = await client.post('/v1/me/export', { password: PASSWORD });
      expect(res.status).toBe(200);
      expect(res.body.data.profile.email).toBe(email);
      expect(res.body.data).toHaveProperty('signInSessions');
      expect(JSON.stringify(res.body)).not.toMatch(/argon2|tokenHash|passwordHash/);
    });

    it('requires the confirmation phrase and password, then deletes and pseudonymises', async () => {
      const client = await TestClient.create(app);
      const { id, email } = await client.register();
      const prisma = prismaOf(app);
      expect(await prisma.auditLog.count({ where: { actorId: id } })).toBeGreaterThan(0);

      expect((await client.delete('/v1/me', { password: PASSWORD })).status).toBe(400);
      expect(
        (
          await client.delete('/v1/me', {
            confirmation: 'DELETE MY ACCOUNT',
            password: 'wrong password!!',
          })
        ).status,
      ).toBe(403);

      const res = await client.delete('/v1/me', {
        confirmation: 'DELETE MY ACCOUNT',
        password: PASSWORD,
      });
      expect(res.status).toBe(204);

      expect(await prisma.user.findUnique({ where: { id } })).toBeNull();
      expect(await prisma.refreshSession.count({ where: { userId: id } })).toBe(0);
      expect(await prisma.auditLog.count({ where: { actorId: id } })).toBe(0);
      expect(await prisma.auditLog.count({ where: { resourceId: id } })).toBe(0);
      expect(await prisma.auditLog.count({ where: { action: 'ACCOUNT_DELETED' } })).toBeGreaterThan(
        0,
      );

      expect((await client.get('/v1/me')).status).toBe(401);
      const again = await TestClient.create(app);
      expect((await again.post('/v1/auth/login', { email, password: PASSWORD })).status).toBe(401);
    });
  });

  describe('rate limiting', () => {
    it('limits login attempts per IP with 429', async () => {
      const limited = await integrationApp({ AUTH_RATE_LIMIT_PER_MINUTE: '3' });
      try {
        const client = await TestClient.create(limited);
        const statuses: number[] = [];
        for (let i = 0; i < 4; i += 1) {
          const res = await client.post('/v1/auth/login', {
            email: uniqueEmail('limited'),
            password: PASSWORD,
          });
          statuses.push(res.status);
          if (res.status === 429) {
            expect(res.body).toMatchObject({ code: 'RATE_LIMITED' });
          }
        }
        expect(statuses).toEqual([401, 401, 401, 429]);
        // Non-auth routes are not affected by the auth limiter.
        expect((await client.get('/v1/auth/csrf')).status).toBe(200);
      } finally {
        await limited.close();
      }
    });
  });
});
