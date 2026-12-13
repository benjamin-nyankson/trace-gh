import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AdminOverviewDto, AuditEventDto, DashboardDto } from '@tracegh/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  integrationApp,
  PASSWORD,
  prismaOf,
  TestClient,
  uniqueEmail,
} from './integration/test-client.js';

const HMAC_KEY = 'integration-test-number-hmac-key-0123456789abcdef';
const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const FIREFOX_ANDROID = 'Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0';

interface Account {
  client: TestClient;
  id: string;
  email: string;
}

describe('dashboard, admin overview, audit filters and settings (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;

  async function account(role: 'USER' | 'MODERATOR' | 'ADMIN' = 'USER'): Promise<Account> {
    const client = await TestClient.create(app);
    const { id, email } = await client.register(uniqueEmail('dash'));
    if (role !== 'USER') {
      await prisma.user.update({ where: { id }, data: { role } });
    }
    return { client, id, email };
  }

  async function signIn(email: string, userAgent: string): Promise<TestClient> {
    const client = await TestClient.create(app);
    const res = await client.post(
      '/v1/auth/login',
      { email, password: PASSWORD },
      { 'User-Agent': userAgent },
    );
    expect(res.status).toBe(200);
    return client;
  }

  beforeAll(async () => {
    app = await integrationApp({ NUMBER_HMAC_KEY: HMAC_KEY, LOOKUP_RATE_LIMIT_PER_MINUTE: '1000' });
    prisma = prismaOf(app);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /v1/dashboard', () => {
    it('requires sign-in', async () => {
      const anonymous = await TestClient.create(app);
      expect((await anonymous.get('/v1/dashboard')).status).toBe(401);
    });

    it('starts at zero for a new account, with nothing invented', async () => {
      const user = await account();
      const res = await user.client.get('/v1/dashboard');
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toContain('no-store');
      const data = res.body.data as DashboardDto;
      expect(data.kpis).toEqual({
        lookups7d: 0,
        lookupsPrev7d: 0,
        savedHistory: 0,
        enrolledDevices: 0,
        devicesLastSeenAt: null,
        sharing: 0,
        viewing: 0,
        reportsPending: 0,
        reportsApproved: 0,
        unreadNotifications: 0,
      });
      expect(data.activity).toEqual([]);
      expect(data.allocation).toEqual([]);
      expect(data.signals).toEqual([]);
    });

    it('counts lookups per account (counts only) and reflects saved history', async () => {
      const user = await account();
      const other = await account();
      for (let i = 0; i < 3; i += 1) {
        expect(
          (await user.client.post('/v1/numbers/lookup', { number: '0241234567' })).status,
        ).toBe(200);
      }
      expect(
        (
          await user.client.post('/v1/numbers/lookup', {
            number: '0201234567',
            saveToHistory: true,
          })
        ).status,
      ).toBe(200);
      expect((await user.client.post('/v1/reports/check', { number: '0241234567' })).status).toBe(
        200,
      );

      const data = (await user.client.get('/v1/dashboard')).body.data as DashboardDto;
      expect(data.kpis.lookups7d).toBe(5);
      expect(data.kpis.savedHistory).toBe(1);
      expect(data.activity).toHaveLength(1);
      expect(data.activity[0]).toMatchObject({
        type: 'LOOKUP',
        subject: expect.stringContaining('*'),
      });
      expect(data.signals).toEqual([{ key: 'NO_REPORTS', label: 'No reports', count: 1 }]);
      // Nothing that could identify a number or place.
      expect(JSON.stringify(data)).not.toMatch(/0201234567|233201234567|latitude|longitude/);

      const rows = await prisma.lookupDailyCount.findMany({ where: { userId: user.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ lookups: 4, scamChecks: 1 });
      expect(Object.keys(rows[0] ?? {}).sort()).toEqual(['day', 'lookups', 'scamChecks', 'userId']);

      // Scoped: another account sees none of it.
      const theirs = (await other.client.get('/v1/dashboard')).body.data as DashboardDto;
      expect(theirs.kpis.lookups7d).toBe(0);
      expect(theirs.activity).toEqual([]);
    });
  });

  describe('GET /v1/admin/overview', () => {
    it('is for admins only; moderators and users are refused and the refusal is audited', async () => {
      const user = await account();
      const moderator = await account('MODERATOR');
      expect((await user.client.get('/v1/admin/overview')).status).toBe(403);
      expect((await moderator.client.get('/v1/admin/overview')).status).toBe(403);
      // The audit write is not awaited by the guard; give it a moment.
      await new Promise((resolve) => setTimeout(resolve, 200));
      const denied = await prisma.auditLog.findFirst({
        where: { action: 'ACCESS_DENIED', actorId: moderator.id },
      });
      expect(denied).toMatchObject({ outcome: 'DENIED', resourceType: 'Route' });
    });

    it('returns totals only, for the chosen period', async () => {
      const admin = await account('ADMIN');
      expect((await admin.client.post('/v1/numbers/lookup', { number: '0241234567' })).status).toBe(
        200,
      );
      const res = await admin.client.get('/v1/admin/overview?period=14');
      expect(res.status).toBe(200);
      const data = res.body.data as AdminOverviewDto;
      expect(data.periodDays).toBe(14);
      expect(data.kpis.users).toBeGreaterThan(0);
      expect(data.kpis.lookupsToday).toBeGreaterThanOrEqual(1);
      expect(data.lookupsPerDay).toHaveLength(14);
      expect(data.lookupsPerDay.at(-1)?.count).toBe(data.kpis.lookupsToday);
      expect(data.reportsByStatus.map((r) => r.key)).toEqual([
        'PENDING',
        'APPROVED',
        'REJECTED',
        'WITHDRAWN',
      ]);
      expect(data.sharesByDuration.map((r) => r.label)).toEqual([
        '15 min',
        '1 hour',
        '4 hours',
        '8 hours',
      ]);
      expect(data.health).toMatchObject({ api: 'up', database: 'up' });
      // No people, emails or numbers anywhere in the response.
      expect(JSON.stringify(data)).not.toMatch(/@example\.test|displayName|email|\+233/);
      expect((await admin.client.get('/v1/admin/overview?period=9')).status).toBe(400);
    });
  });

  describe('GET /v1/admin/audit', () => {
    it('masks actors, never names an account on a failed sign-in, and filters', async () => {
      const admin = await account('ADMIN');
      const target = await account();
      const anonymous = await TestClient.create(app);
      expect(
        (
          await anonymous.post('/v1/auth/login', {
            email: target.email,
            password: 'wrong password!',
          })
        ).status,
      ).toBe(401);

      const failed = await admin.client.get('/v1/admin/audit?action=AUTH_LOGIN&outcome=FAILURE');
      expect(failed.status).toBe(200);
      const events = failed.body.data as AuditEventDto[];
      expect(events.length).toBeGreaterThan(0);
      for (const event of events) {
        expect(event).toMatchObject({ action: 'AUTH_LOGIN', outcome: 'FAILURE', actorRef: null });
      }
      expect(failed.body.meta.filters).toEqual({
        action: 'AUTH_LOGIN',
        outcome: 'FAILURE',
        from: null,
        to: null,
      });

      const registered = await admin.client.get('/v1/admin/audit?action=AUTH_REGISTER&limit=100');
      const mine = (registered.body.data as AuditEventDto[]).find(
        (e) => e.actorRef === `usr_…${target.id.replaceAll('-', '').slice(-4)}`,
      );
      expect(mine).toMatchObject({ actorRole: 'USER' });
      expect(JSON.stringify(registered.body)).not.toContain(target.id);

      const future = new Date(Date.now() + 86_400_000).toISOString();
      const empty = await admin.client.get(`/v1/admin/audit?from=${encodeURIComponent(future)}`);
      expect(empty.body.data).toEqual([]);
      expect((await admin.client.get('/v1/admin/audit?outcome=MAYBE')).status).toBe(400);

      const actions = await admin.client.get('/v1/admin/audit/actions');
      expect(actions.body.data).toContain('AUTH_LOGIN');
      expect((await target.client.get('/v1/admin/audit/actions')).status).toBe(403);
    });
  });

  describe('settings', () => {
    it('updates the display name and preferences, and validates input', async () => {
      const user = await account();
      const profile = (await user.client.get('/v1/me')).body.data;
      expect(profile.preferences).toEqual({
        historyByDefault: false,
        saveLookupsByDefault: false,
        notifyReviews: true,
        notifySharing: true,
      });
      const res = await user.client.patch('/v1/me', {
        displayName: '  Ama Mensah  ',
        saveLookupsByDefault: true,
        notifySharing: false,
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        displayName: 'Ama Mensah',
        preferences: { saveLookupsByDefault: true, notifySharing: false, notifyReviews: true },
      });
      expect((await user.client.patch('/v1/me', { displayName: '   ' })).status).toBe(400);
      expect((await user.client.patch('/v1/me', { email: 'x@example.test' })).status).toBe(400);
      expect((await user.client.patch('/v1/me', { notifyReviews: 'yes' })).status).toBe(400);
    });

    it('shows a coarse browser label per sign-in and signs out the others', async () => {
      const user = await account();
      const laptop = await signIn(user.email, CHROME_WINDOWS);
      await signIn(user.email, FIREFOX_ANDROID);

      const sessions = (await laptop.get('/v1/me/sessions')).body.data as {
        current: boolean;
        platformLabel: string | null;
      }[];
      expect(sessions.find((s) => s.current)?.platformLabel).toBe('Chrome on Windows');
      expect(sessions.map((s) => s.platformLabel)).toContain('Firefox on Android');

      const res = await laptop.post('/v1/me/sessions/sign-out-others');
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ signedOut: 2, sharesEnded: 0 });
      const after = (await laptop.get('/v1/me/sessions')).body.data as unknown[];
      expect(after).toHaveLength(1);
      // Signed out immediately: the access token is refused too, not only the refresh.
      expect((await user.client.get('/v1/me')).status).toBe(401);
      expect((await laptop.get('/v1/me')).status).toBe(200);
      expect((await user.client.post('/v1/auth/refresh')).status).toBe(401);
    });

    it('changes the password only with the current one, and signs out other sessions', async () => {
      const user = await account();
      const other = await signIn(user.email, FIREFOX_ANDROID);
      const wrong = await user.client.post('/v1/me/password', {
        currentPassword: 'not my password',
        newPassword: 'a brand new passphrase',
      });
      expect(wrong.status).toBe(403);
      expect(
        (
          await user.client.post('/v1/me/password', {
            currentPassword: PASSWORD,
            newPassword: 'short',
          })
        ).status,
      ).toBe(400);
      const ok = await user.client.post('/v1/me/password', {
        currentPassword: PASSWORD,
        newPassword: 'a brand new passphrase',
      });
      expect(ok.status).toBe(200);
      expect(ok.body.data.signedOut).toBe(1);
      expect((await other.post('/v1/auth/refresh')).status).toBe(401);

      const fresh = await TestClient.create(app);
      expect(
        (await fresh.post('/v1/auth/login', { email: user.email, password: PASSWORD })).status,
      ).toBe(401);
      expect(
        (
          await fresh.post('/v1/auth/login', {
            email: user.email,
            password: 'a brand new passphrase',
          })
        ).status,
      ).toBe(200);
      const audit = await prisma.auditLog.findMany({
        where: { action: 'ACCOUNT_PASSWORD_CHANGED', actorId: user.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(audit.map((a) => a.outcome)).toEqual(['FAILURE', 'SUCCESS']);
    });
  });
});
