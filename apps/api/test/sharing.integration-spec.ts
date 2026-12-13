import type { AddressInfo } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SHARING_SOCKET } from '@tracegh/constants';
import type {
  SessionEndedEvent,
  SessionLocationEvent,
  SessionSubscribeAck,
  SharingSessionDto,
} from '@tracegh/types';
import { io, type Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { SharingCleanupService } from '../src/sharing/sharing-cleanup.service.js';
import { TEST_APP_ORIGIN } from './create-test-app.js';
import {
  integrationApp,
  PASSWORD,
  prismaOf,
  TestClient,
  uniqueEmail,
} from './integration/test-client.js';

// Synthetic coordinates only (rounded points in central Accra); no real location fixtures.
const ACCRA = { latitude: 5.6037, longitude: -0.187 };
const MINUTE = 60_000;

interface Account {
  client: TestClient;
  id: string;
  email: string;
}

let lastCapture = 0;
/** Strictly increasing capture times close to "now" (points must be fresh and ordered). */
function nextCapture(): string {
  lastCapture = Math.max(Date.now(), lastCapture + 1);
  return new Date(lastCapture).toISOString();
}

let eventCounter = 0;
function point(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  eventCounter += 1;
  return {
    ...ACCRA,
    accuracyM: 18,
    capturedAt: nextCapture(),
    clientEventId: `evt-${String(Date.now())}-${String(eventCounter)}`,
    ...overrides,
  };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('consent-based sharing (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let baseUrl: string;
  /** Device credential cookies by device id (HttpOnly; captured from Set-Cookie). */
  const deviceCookies = new Map<string, string>();

  async function account(options: { verified?: boolean; name?: string } = {}): Promise<Account> {
    const client = await TestClient.create(app);
    const email = uniqueEmail('share');
    const { id } = await client.register(email, options.name ?? 'Test User');
    if (options.verified !== false) {
      await prisma.user.update({ where: { id }, data: { verifiedAt: new Date() } });
    }
    return { client, id, email };
  }

  /** A second browser signed in to the same account (no device credential). */
  async function secondBrowser(owner: Account): Promise<TestClient> {
    const client = await TestClient.create(app);
    const res = await client.post('/v1/auth/login', { email: owner.email, password: PASSWORD });
    expect(res.status).toBe(200);
    return client;
  }

  async function enrollDevice(owner: Account, label = 'Synthetic phone'): Promise<string> {
    const start = await owner.client.post('/v1/devices', { label });
    expect(start.status).toBe(201);
    const id: string = start.body.data.device.id;
    const enroll = await owner.client.post(`/v1/devices/${id}/enroll`, {
      code: start.body.data.code,
    });
    expect(enroll.status).toBe(200);
    const cookie = ([] as string[])
      .concat(enroll.headers['set-cookie'] ?? [])
      .find((c) => c.startsWith('tgh_dev='));
    deviceCookies.set(id, cookie?.split(';')[0] ?? '');
    return id;
  }

  async function invite(
    owner: Account,
    deviceId: string,
    viewerEmail: string,
    extra: Record<string, unknown> = {},
  ): Promise<SharingSessionDto> {
    const res = await owner.client.post('/v1/sessions', {
      deviceId,
      viewerEmail,
      durationMinutes: 60,
      ...extra,
    });
    expect(res.status).toBe(201);
    return res.body.data as SharingSessionDto;
  }

  async function activeSession(
    extra: Record<string, unknown> = {},
  ): Promise<{ owner: Account; viewer: Account; deviceId: string; sessionId: string }> {
    const owner = await account({ name: 'Kofi Test' });
    const viewer = await account({ name: 'Ama Test' });
    const deviceId = await enrollDevice(owner);
    const session = await invite(owner, deviceId, viewer.email, extra);
    expect(
      (await owner.client.post(`/v1/sessions/${session.id}/grant`, { confirm: true })).status,
    ).toBe(200);
    const accepted = await viewer.client.post(`/v1/sessions/${session.id}/accept`, {
      confirmScope: true,
    });
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.status).toBe('ACTIVE');
    return { owner, viewer, deviceId, sessionId: session.id };
  }

  /** Moves a session's clock back so its end (and invitation) are in the past. */
  async function backdate(
    sessionId: string,
    options: { invitationOnly?: boolean } = {},
  ): Promise<void> {
    const now = Date.now();
    await prisma.trackingSession.update({
      where: { id: sessionId },
      data: options.invitationOnly
        ? {
            createdAt: new Date(now - 20 * MINUTE),
            inviteExpiresAt: new Date(now - 5 * MINUTE),
            expiresAt: new Date(now + 40 * MINUTE),
          }
        : {
            createdAt: new Date(now - 2 * 60 * MINUTE),
            inviteExpiresAt: new Date(now - 110 * MINUTE),
            expiresAt: new Date(now - 60 * MINUTE),
          },
    });
  }

  beforeAll(async () => {
    app = await integrationApp({
      SHARING_CLEANUP_INTERVAL_SECONDS: '0',
      SHARING_MIN_POINT_INTERVAL_SECONDS: '0',
    });
    await app.listen(0, '127.0.0.1');
    baseUrl = `http://127.0.0.1:${String((app.getHttpServer().address() as AddressInfo).port)}`;
    prisma = prismaOf(app);
  });

  afterAll(async () => {
    await app.close();
  });

  // ---- devices ---------------------------------------------------------------------------

  describe('device enrollment', () => {
    it('issues a single-use code and binds an HttpOnly credential with no hardware data', async () => {
      const owner = await account();
      const start = await owner.client.post('/v1/devices', { label: 'Galaxy A14' });
      expect(start.status).toBe(201);
      expect(start.body.data.code).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
      expect(start.body.data.device.status).toBe('PENDING');

      const id: string = start.body.data.device.id;
      const enroll = await owner.client.post(`/v1/devices/${id}/enroll`, {
        code: (start.body.data.code as string).toLowerCase(),
      });
      expect(enroll.status).toBe(200);
      expect(enroll.body.data).toMatchObject({ status: 'ENROLLED', isThisDevice: true });
      const cookie = ([] as string[])
        .concat(enroll.headers['set-cookie'] ?? [])
        .find((c) => c.startsWith('tgh_dev='));
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Strict/i);
      expect(Object.keys(enroll.body.data).sort()).toEqual(
        [
          'createdAt',
          'enrolledAt',
          'id',
          'isThisDevice',
          'label',
          'lastSeenAt',
          'openSessionCount',
          'platformLabel',
          'revokedAt',
          'sharingWith',
          'status',
        ].sort(),
      );

      // Single use.
      const again = await owner.client.post(`/v1/devices/${id}/enroll`, {
        code: start.body.data.code,
      });
      expect(again.status).toBe(400);
      expect(again.body.code).toBe('ENROLLMENT_CODE_INVALID');

      // Raw secrets are never stored.
      const row = await prisma.registeredDevice.findUniqueOrThrow({ where: { id } });
      expect(row.enrollmentCodeHash).toBeNull();
      expect(row.enrollmentCredentialHash).not.toContain(cookie?.split('.')[1]?.split(';')[0]);
    });

    it('invalidates a code after too many wrong attempts and rejects expired codes', async () => {
      const owner = await account();
      const start = await owner.client.post('/v1/devices', { label: 'Phone A' });
      const id: string = start.body.data.device.id;
      for (let i = 0; i < 5; i += 1) {
        const wrong = await owner.client.post(`/v1/devices/${id}/enroll`, { code: 'ZZZZZZ' });
        expect(wrong.body.code).toBe('ENROLLMENT_CODE_INVALID');
      }
      const late = await owner.client.post(`/v1/devices/${id}/enroll`, {
        code: start.body.data.code,
      });
      expect(late.status).toBe(400);

      const second = await owner.client.post('/v1/devices', { label: 'Phone B' });
      await prisma.registeredDevice.update({
        where: { id: second.body.data.device.id },
        data: { enrollmentCodeExpiresAt: new Date(Date.now() - 1000) },
      });
      const expired = await owner.client.post('/v1/devices/enroll', {
        code: second.body.data.code,
      });
      expect(expired.status).toBe(400);
      expect(expired.body.code).toBe('ENROLLMENT_CODE_INVALID');
    });

    it('redeems a code on a second browser of the same account, never another account', async () => {
      const owner = await account();
      const stranger = await account();
      const start = await owner.client.post('/v1/devices', { label: 'Tablet' });
      const code: string = start.body.data.code;

      const byStranger = await stranger.client.post('/v1/devices/enroll', { code });
      expect(byStranger.status).toBe(400);
      const byStrangerId = await stranger.client.post(
        `/v1/devices/${String(start.body.data.device.id)}/enroll`,
        { code },
      );
      expect(byStrangerId.status).toBe(404);

      const browser = await secondBrowser(owner);
      const redeemed = await browser.post('/v1/devices/enroll', { code, label: 'Kitchen tablet' });
      expect(redeemed.status).toBe(200);
      expect(redeemed.body.data).toMatchObject({ label: 'Kitchen tablet', isThisDevice: true });

      const ownerList = await owner.client.get('/v1/devices');
      expect(ownerList.body.data).toHaveLength(1);
      expect(ownerList.body.data[0].isThisDevice).toBe(false);
    });

    it('lets only the owner see and revoke devices', async () => {
      const owner = await account();
      const stranger = await account();
      const deviceId = await enrollDevice(owner);
      expect((await stranger.client.get('/v1/devices')).body.data).toEqual([]);
      expect((await stranger.client.delete(`/v1/devices/${deviceId}`)).status).toBe(404);
      expect((await owner.client.delete(`/v1/devices/${deviceId}`)).status).toBe(204);
      const list = await owner.client.get('/v1/devices');
      expect(list.body.data[0].status).toBe('REVOKED');
    });
  });

  // ---- sessions --------------------------------------------------------------------------

  describe('session creation', () => {
    it('requires a verified email, an enrolled own device and an offered duration', async () => {
      const unverified = await account({ verified: false });
      const device = await enrollDevice(unverified);
      const res = await unverified.client.post('/v1/sessions', {
        deviceId: device,
        viewerEmail: 'someone@example.test',
        durationMinutes: 60,
      });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('EMAIL_NOT_VERIFIED');

      const owner = await account();
      const pendingDevice = (await owner.client.post('/v1/devices', { label: 'Pending' })).body.data
        .device.id as string;
      const notEnrolled = await owner.client.post('/v1/sessions', {
        deviceId: pendingDevice,
        viewerEmail: 'someone@example.test',
        durationMinutes: 60,
      });
      expect(notEnrolled.status).toBe(400);

      const other = await account();
      const othersDevice = await enrollDevice(other);
      const notMine = await owner.client.post('/v1/sessions', {
        deviceId: othersDevice,
        viewerEmail: 'someone@example.test',
        durationMinutes: 60,
      });
      expect(notMine.status).toBe(400);

      const mine = await enrollDevice(owner);
      for (const durationMinutes of [5, 90, 1440]) {
        const bad = await owner.client.post('/v1/sessions', {
          deviceId: mine,
          viewerEmail: 'someone@example.test',
          durationMinutes,
        });
        expect(bad.status).toBe(400);
      }
      const self = await owner.client.post('/v1/sessions', {
        deviceId: mine,
        viewerEmail: owner.email.toUpperCase(),
        durationMinutes: 60,
      });
      expect(self.status).toBe(400);
    });

    it('answers the same whether or not an account uses the invited email', async () => {
      const owner = await account();
      const viewer = await account();
      const deviceId = await enrollDevice(owner);
      const existing = await invite(owner, deviceId, viewer.email);
      const missing = await invite(owner, deviceId, uniqueEmail('nobody'));

      const shape = (s: SharingSessionDto): unknown => ({
        status: s.status,
        ownerConsented: s.ownerConsented,
        viewerAccepted: s.viewerAccepted,
        viewerName: s.viewer.displayName,
        keys: Object.keys(s).sort(),
        viewerKeys: Object.keys(s.viewer).sort(),
      });
      expect(shape(existing)).toEqual(shape(missing));
      expect(existing.viewer).toEqual({ displayName: null, email: viewer.email });
      expect(existing.status).toBe('PENDING');
    });

    it('limits open invitations per owner', async () => {
      const owner = await account();
      const deviceId = await enrollDevice(owner);
      for (let i = 0; i < 5; i += 1) {
        await invite(owner, deviceId, uniqueEmail('limit'));
      }
      const sixth = await owner.client.post('/v1/sessions', {
        deviceId,
        viewerEmail: uniqueEmail('limit'),
        durationMinutes: 15,
      });
      expect(sixth.status).toBe(429);
    });
  });

  describe('consent', () => {
    it('stays pending until the owner consents and the viewer accepts, in either order', async () => {
      const owner = await account({ name: 'Kofi Test' });
      const viewer = await account({ name: 'Ama Test' });
      const deviceId = await enrollDevice(owner);

      const first = await invite(owner, deviceId, viewer.email);
      const accepted = await viewer.client.post(`/v1/sessions/${first.id}/accept`, {
        confirmScope: true,
      });
      expect(accepted.body.data).toMatchObject({ status: 'PENDING', viewerAccepted: true });
      expect(accepted.body.data.owner).toEqual({
        displayName: 'Kofi Test',
        email: expect.stringMatching(/^sh•••@example\.test$/) as unknown,
      });
      const granted = await owner.client.post(`/v1/sessions/${first.id}/grant`, { confirm: true });
      expect(granted.body.data).toMatchObject({ status: 'ACTIVE', ownerConsented: true });
      expect(granted.body.data.viewer.displayName).toBe('Ama Test');

      const second = await invite(owner, deviceId, viewer.email);
      await owner.client.post(`/v1/sessions/${second.id}/grant`, { confirm: true });
      expect((await owner.client.get(`/v1/sessions/${second.id}`)).body.data.status).toBe(
        'PENDING',
      );
      const later = await viewer.client.post(`/v1/sessions/${second.id}/accept`, {
        confirmScope: true,
      });
      expect(later.body.data.status).toBe('ACTIVE');

      const records = await prisma.consentRecord.findMany({ where: { sessionId: first.id } });
      expect(records.map((r) => r.scope).sort()).toEqual(['owner:live', 'viewer:accept:live']);
    });

    it('never implies consent: confirmation flags are required', async () => {
      const owner = await account();
      const viewer = await account();
      const deviceId = await enrollDevice(owner);
      const session = await invite(owner, deviceId, viewer.email);
      expect((await owner.client.post(`/v1/sessions/${session.id}/grant`, {})).status).toBe(400);
      expect(
        (await owner.client.post(`/v1/sessions/${session.id}/grant`, { confirm: 'yes' })).status,
      ).toBe(400);
      expect((await viewer.client.post(`/v1/sessions/${session.id}/accept`, {})).status).toBe(400);
    });

    it('lets the viewer decline: nothing is shared and the owner sees DECLINED', async () => {
      const owner = await account();
      const viewer = await account();
      const deviceId = await enrollDevice(owner);
      const session = await invite(owner, deviceId, viewer.email);
      await owner.client.post(`/v1/sessions/${session.id}/grant`, { confirm: true });
      const declined = await viewer.client.post(`/v1/sessions/${session.id}/revoke`);
      expect(declined.body.data).toMatchObject({ status: 'REVOKED', endReason: 'DECLINED' });
      const ownerView = await owner.client.get(`/v1/sessions/${session.id}`);
      expect(ownerView.body.data.endReason).toBe('DECLINED');
      const upload = await owner.client.post(`/v1/sessions/${session.id}/points`, point());
      expect(upload.status).toBe(409);
      expect(upload.body.code).toBe('SESSION_NOT_ACTIVE');
    });

    it('only the invited viewer can accept, and only the owner can grant', async () => {
      const owner = await account();
      const viewer = await account();
      const stranger = await account();
      const deviceId = await enrollDevice(owner);
      const session = await invite(owner, deviceId, viewer.email);
      expect(
        (await stranger.client.post(`/v1/sessions/${session.id}/accept`, { confirmScope: true }))
          .status,
      ).toBe(404);
      expect(
        (await viewer.client.post(`/v1/sessions/${session.id}/grant`, { confirm: true })).status,
      ).toBe(404);
      expect(
        (await owner.client.post(`/v1/sessions/${session.id}/accept`, { confirmScope: true }))
          .status,
      ).toBe(404);
    });
  });

  // ---- points and access -----------------------------------------------------------------

  describe('point ingestion', () => {
    it('accepts points only from the enrolled device credential of an active session', async () => {
      const { owner, viewer, sessionId } = await activeSession();
      const stranger = await account();
      const browser = await secondBrowser(owner);

      expect(
        (await owner.client.post(`/v1/sessions/${sessionId}/points`, point())).body.data.status,
      ).toBe('ACCEPTED');
      const noCredential = await browser.post(`/v1/sessions/${sessionId}/points`, point());
      expect(noCredential.status).toBe(403);
      expect(noCredential.body.code).toBe('DEVICE_CREDENTIAL_REQUIRED');
      expect((await viewer.client.post(`/v1/sessions/${sessionId}/points`, point())).status).toBe(
        404,
      );
      expect((await stranger.client.post(`/v1/sessions/${sessionId}/points`, point())).status).toBe(
        404,
      );

      // A credential for another of the owner's devices does not fit this session.
      await enrollDevice({ ...owner, client: browser }, 'Other phone');
      const wrongDevice = await browser.post(`/v1/sessions/${sessionId}/points`, point());
      expect(wrongDevice.status).toBe(403);
    });

    it('treats a repeated clientEventId as a duplicate and stores it once', async () => {
      const { owner, sessionId } = await activeSession();
      const body = point();
      const first = await owner.client.post(`/v1/sessions/${sessionId}/points`, body);
      const second = await owner.client.post(`/v1/sessions/${sessionId}/points`, body);
      expect(first.body.data.status).toBe('ACCEPTED');
      expect(second.body.data.status).toBe('DUPLICATE');
      const rows = await prisma.locationPoint.count({
        where: { sessionId, clientEventId: body['clientEventId'] as string },
      });
      expect(rows).toBe(1);
    });

    it('rejects stale, future-dated, imprecise and malformed points', async () => {
      const { owner, sessionId } = await activeSession();
      const path = `/v1/sessions/${sessionId}/points`;
      const stale = await owner.client.post(
        path,
        point({ capturedAt: new Date(Date.now() - 3 * MINUTE).toISOString() }),
      );
      expect(stale.status).toBe(422);
      expect(stale.body).toMatchObject({ code: 'LOCATION_REJECTED', details: { reason: 'STALE' } });
      const future = await owner.client.post(
        path,
        point({ capturedAt: new Date(Date.now() + 5 * MINUTE).toISOString() }),
      );
      expect(future.body.details).toEqual({ reason: 'FUTURE' });
      for (const bad of [
        { latitude: 91 },
        { longitude: -181 },
        { accuracyM: -1 },
        { accuracyM: 10_000 },
        { clientEventId: 'has spaces' },
        { capturedAt: 'yesterday' },
        { extra: 'field' },
      ]) {
        expect((await owner.client.post(path, point(bad))).status).toBe(400);
      }
      // Error responses never echo coordinates.
      expect(JSON.stringify(stale.body)).not.toContain('5.6037');
    });

    it('keeps only the latest point without history, and a trail with history', async () => {
      const live = await activeSession();
      for (let i = 0; i < 3; i += 1) {
        await live.owner.client.post(`/v1/sessions/${live.sessionId}/points`, point());
      }
      expect(await prisma.locationPoint.count({ where: { sessionId: live.sessionId } })).toBe(1);
      const noTrail = await live.owner.client.get(`/v1/sessions/${live.sessionId}/history`);
      expect(noTrail.status).toBe(403);

      const trail = await activeSession({ historyEnabled: true });
      for (let i = 0; i < 3; i += 1) {
        await trail.owner.client.post(`/v1/sessions/${trail.sessionId}/points`, point());
      }
      const viewerTrail = await trail.viewer.client.get(`/v1/sessions/${trail.sessionId}/history`);
      expect(viewerTrail.status).toBe(200);
      expect(viewerTrail.body.data).toHaveLength(3);
      const paged = await trail.owner.client.get(`/v1/sessions/${trail.sessionId}/history?limit=2`);
      expect(paged.body.data).toHaveLength(2);
      const rest = await trail.owner.client.get(
        `/v1/sessions/${trail.sessionId}/history?limit=2&cursor=${String(paged.body.meta.nextCursor)}`,
      );
      expect(rest.body.data).toHaveLength(1);
    });

    it('ignores out-of-order points and enforces the minimum interval', async () => {
      const { owner, sessionId } = await activeSession();
      // Both captures are after consent (and within the allowed clock skew); the second is older.
      const base = Date.now();
      const newer = point({ capturedAt: new Date(base + 2000).toISOString() });
      expect(
        (await owner.client.post(`/v1/sessions/${sessionId}/points`, newer)).body.data.status,
      ).toBe('ACCEPTED');
      const older = await owner.client.post(
        `/v1/sessions/${sessionId}/points`,
        point({ capturedAt: new Date(base + 1000).toISOString() }),
      );
      expect(older.body.data.status).toBe('OUT_OF_ORDER');

      // A second instance of the API on the same database with the 5 s floor switched on.
      const throttled = await integrationApp({
        SHARING_CLEANUP_INTERVAL_SECONDS: '0',
        SHARING_MIN_POINT_INTERVAL_SECONDS: '5',
      });
      try {
        const session = await prisma.trackingSession.findUniqueOrThrow({
          where: { id: sessionId },
        });
        const tooSoon = await request(throttled.getHttpServer())
          .post(`/v1/sessions/${sessionId}/points`)
          .set('Origin', TEST_APP_ORIGIN)
          .set('x-csrf-token', owner.client.csrf)
          .set(
            'Cookie',
            [
              `tgh_at=${owner.client.lastAccessToken ?? ''}`,
              `tgh_csrf=${owner.client.csrf}`,
              deviceCookies.get(session.deviceId) ?? '',
            ].join('; '),
          )
          .send(point({ capturedAt: new Date(base + 3000).toISOString() }));
        expect(tooSoon.status).toBe(429);
        expect(tooSoon.body.code).toBe('RATE_LIMITED');
      } finally {
        await throttled.close();
      }
    });
  });

  describe('reading locations', () => {
    it('shows the latest point to participants only, flagged when stale', async () => {
      const { owner, viewer, sessionId } = await activeSession();
      const admin = await account();
      await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
      const stranger = await account();

      await owner.client.post(`/v1/sessions/${sessionId}/points`, point());
      const seen = await viewer.client.get(`/v1/sessions/${sessionId}/location`);
      expect(seen.status).toBe(200);
      expect(seen.headers['cache-control']).toBe('no-store');
      expect(seen.body.data).toMatchObject({
        status: 'ACTIVE',
        stale: false,
        staleAfterSeconds: 120,
      });
      expect(seen.body.data.point).toMatchObject(ACCRA);

      // Admin role grants no access to private locations; strangers get 404 everywhere.
      for (const outsider of [admin, stranger]) {
        for (const path of ['', '/location', '/history']) {
          expect((await outsider.client.get(`/v1/sessions/${sessionId}${path}`)).status).toBe(404);
        }
        const list = await outsider.client.get('/v1/sessions');
        const ids = (list.body.data as SharingSessionDto[]).map((s) => s.id);
        expect(ids).not.toContain(sessionId);
      }

      await prisma.locationPoint.updateMany({
        where: { sessionId },
        data: { capturedAt: new Date(Date.now() - 5 * MINUTE) },
      });
      const stale = await viewer.client.get(`/v1/sessions/${sessionId}/location`);
      expect(stale.body.data.stale).toBe(true);
    });

    it('gives a pending invitee no coordinates', async () => {
      const owner = await account();
      const viewer = await account();
      const deviceId = await enrollDevice(owner);
      const session = await invite(owner, deviceId, viewer.email);
      const res = await viewer.client.get(`/v1/sessions/${session.id}/location`);
      expect(res.body.data).toMatchObject({ status: 'PENDING', point: null });
    });
  });

  // ---- ending ----------------------------------------------------------------------------

  describe('revocation and expiry', () => {
    it('owner stop ends access at once and deletes live-only coordinates', async () => {
      const { owner, viewer, sessionId } = await activeSession();
      await owner.client.post(`/v1/sessions/${sessionId}/points`, point());
      const stopped = await owner.client.post(`/v1/sessions/${sessionId}/revoke`);
      expect(stopped.body.data).toMatchObject({ status: 'REVOKED', endReason: 'OWNER_STOPPED' });
      expect(await prisma.locationPoint.count({ where: { sessionId } })).toBe(0);
      const after = await viewer.client.get(`/v1/sessions/${sessionId}/location`);
      expect(after.body.data.point).toBeNull();
      expect((await owner.client.post(`/v1/sessions/${sessionId}/points`, point())).status).toBe(
        409,
      );
      const revoke = await prisma.consentRecord.findFirst({
        where: { sessionId, action: 'REVOKE' },
      });
      expect(revoke?.actorId).toBe(owner.id);
    });

    it('viewer can stop viewing (own access); the trail stays with the owner only', async () => {
      const { owner, viewer, sessionId } = await activeSession({ historyEnabled: true });
      await owner.client.post(`/v1/sessions/${sessionId}/points`, point());
      const left = await viewer.client.post(`/v1/sessions/${sessionId}/revoke`);
      expect(left.body.data.endReason).toBe('VIEWER_LEFT');
      expect((await viewer.client.get(`/v1/sessions/${sessionId}/history`)).status).toBe(403);
      const ownerTrail = await owner.client.get(`/v1/sessions/${sessionId}/history`);
      expect(ownerTrail.status).toBe(200);
      expect(ownerTrail.body.data).toHaveLength(1);
    });

    it('revoking the device ends its sessions and stops uploads', async () => {
      const { owner, viewer, deviceId, sessionId } = await activeSession();
      expect((await owner.client.delete(`/v1/devices/${deviceId}`)).status).toBe(204);
      const view = await viewer.client.get(`/v1/sessions/${sessionId}`);
      expect(view.body.data).toMatchObject({ status: 'REVOKED', endReason: 'DEVICE_REVOKED' });
      const upload = await owner.client.post(`/v1/sessions/${sessionId}/points`, point());
      expect(upload.status).toBe(403);
      expect(upload.body.code).toBe('DEVICE_CREDENTIAL_REQUIRED');
    });

    it('expires sessions on access, and unanswered invitations', async () => {
      const { owner, viewer, sessionId } = await activeSession();
      await backdate(sessionId);
      const expired = await viewer.client.get(`/v1/sessions/${sessionId}/location`);
      expect(expired.body.data).toMatchObject({ status: 'EXPIRED', point: null });
      expect((await owner.client.post(`/v1/sessions/${sessionId}/points`, point())).status).toBe(
        409,
      );

      const other = await account();
      const deviceId = await enrollDevice(owner, 'Another phone');
      const pending = await invite(owner, deviceId, other.email);
      await backdate(pending.id, { invitationOnly: true });
      const late = await other.client.post(`/v1/sessions/${pending.id}/accept`, {
        confirmScope: true,
      });
      expect(late.status).toBe(409);
      const session = await owner.client.get(`/v1/sessions/${pending.id}`);
      expect(session.body.data).toMatchObject({
        status: 'EXPIRED',
        endReason: 'INVITATION_EXPIRED',
      });
    });

    it('cleanup expires due sessions and purges history past retention', async () => {
      const { owner, sessionId } = await activeSession({ historyEnabled: true });
      await owner.client.post(`/v1/sessions/${sessionId}/points`, point());
      const old = await prisma.locationPoint.findFirstOrThrow({ where: { sessionId } });
      await prisma.locationPoint.create({
        data: {
          sessionId,
          deviceId: old.deviceId,
          ...ACCRA,
          accuracyM: 20,
          capturedAt: new Date(Date.now() - 8 * 24 * 60 * MINUTE),
          clientEventId: `old-${String(Date.now())}`,
        },
      });
      await backdate(sessionId);

      const result = await app.get(SharingCleanupService).runOnce();
      expect(result?.expiredSessions).toBeGreaterThanOrEqual(1);
      expect(result?.purgedPoints).toBeGreaterThanOrEqual(1);
      const session = await prisma.trackingSession.findUniqueOrThrow({ where: { id: sessionId } });
      expect(session.status).toBe('EXPIRED');
      expect(await prisma.locationPoint.count({ where: { sessionId } })).toBe(1);
    });
  });

  // ---- sockets ---------------------------------------------------------------------------

  describe('owner trails', () => {
    it("lists only the owner's kept trails, with counts and no coordinates", async () => {
      const { owner, viewer, sessionId } = await activeSession({ historyEnabled: true });
      for (let i = 0; i < 2; i += 1) {
        await owner.client.post(`/v1/sessions/${sessionId}/points`, point());
      }
      const mine = await owner.client.get('/v1/sessions/trails');
      expect(mine.status).toBe(200);
      const row = (mine.body.data as { session: { id: string }; pointCount: number }[]).find(
        (t) => t.session.id === sessionId,
      );
      expect(row?.pointCount).toBe(2);
      expect(JSON.stringify(mine.body)).not.toMatch(/latitude|longitude/);
      const theirs = await viewer.client.get('/v1/sessions/trails');
      expect(theirs.status).toBe(200);
      expect(
        (theirs.body.data as { session: { id: string } }[]).some((t) => t.session.id === sessionId),
      ).toBe(false);
    });

    it('deletes a trail only for the owner, only after the session ends, and audits it', async () => {
      const { owner, viewer, sessionId } = await activeSession({ historyEnabled: true });
      await owner.client.post(`/v1/sessions/${sessionId}/points`, point());
      expect((await owner.client.delete(`/v1/sessions/${sessionId}/history`)).status).toBe(409);
      await owner.client.post(`/v1/sessions/${sessionId}/revoke`);
      expect((await viewer.client.delete(`/v1/sessions/${sessionId}/history`)).status).toBe(404);
      const stranger = await account();
      expect((await stranger.client.delete(`/v1/sessions/${sessionId}/history`)).status).toBe(404);
      const deleted = await owner.client.delete(`/v1/sessions/${sessionId}/history`);
      expect(deleted.status).toBe(200);
      expect(deleted.body.data.deleted).toBe(1);
      expect(await prisma.locationPoint.count({ where: { sessionId } })).toBe(0);
      const audit = await prisma.auditLog.findFirst({
        where: { action: 'LOCATION_HISTORY_DELETED', resourceId: sessionId },
      });
      expect(audit?.outcome).toBe('SUCCESS');
    });
  });

  describe('socket streams', () => {
    const open: ClientSocket[] = [];

    function connect(acc: Account, origin = TEST_APP_ORIGIN): ClientSocket {
      const socket = io(`${baseUrl}${SHARING_SOCKET.namespace}`, {
        path: SHARING_SOCKET.path,
        addTrailingSlash: false,
        transports: ['websocket'],
        reconnection: false,
        forceNew: true,
        extraHeaders: {
          origin,
          cookie: `tgh_at=${acc.client.lastAccessToken ?? ''}`,
        },
      });
      open.push(socket);
      return socket;
    }

    function connected(socket: ClientSocket): Promise<void> {
      return new Promise((resolve, reject) => {
        socket.once('connect', () => {
          resolve();
        });
        socket.once('connect_error', (error) => {
          reject(error);
        });
      });
    }

    function connectError(socket: ClientSocket): Promise<string> {
      return new Promise((resolve) => {
        socket.once('connect_error', (error) => {
          resolve(error.message);
        });
        socket.once('connect', () => {
          resolve('connected');
        });
      });
    }

    function subscribe(socket: ClientSocket, sessionId: string): Promise<SessionSubscribeAck> {
      return socket.timeout(5000).emitWithAck(SHARING_SOCKET.events.subscribe, { sessionId });
    }

    function collect<T>(socket: ClientSocket, event: string): T[] {
      const received: T[] = [];
      socket.on(event, (payload: T) => {
        received.push(payload);
      });
      return received;
    }

    afterAll(() => {
      for (const socket of open) {
        socket.disconnect();
      }
    });

    it('rejects handshakes without a sign-in or from another origin', async () => {
      const acc = await account();
      const anonymous = io(`${baseUrl}${SHARING_SOCKET.namespace}`, {
        path: SHARING_SOCKET.path,
        addTrailingSlash: false,
        transports: ['websocket'],
        reconnection: false,
        forceNew: true,
        extraHeaders: { origin: TEST_APP_ORIGIN },
      });
      open.push(anonymous);
      expect(await connectError(anonymous)).toBe('UNAUTHENTICATED');
      expect(await connectError(connect(acc, 'https://evil.example'))).not.toBe('connected');
    });

    it('streams points to the accepted viewer only, once per event', async () => {
      const { owner, viewer, sessionId } = await activeSession();
      const stranger = await account();
      const pendingInvitee = await account();

      const viewerSocket = connect(viewer);
      const strangerSocket = connect(stranger);
      await Promise.all([connected(viewerSocket), connected(strangerSocket)]);
      expect(await subscribe(viewerSocket, sessionId)).toMatchObject({
        ok: true,
        status: 'ACTIVE',
      });
      expect(await subscribe(strangerSocket, sessionId)).toEqual({ ok: false, code: 'NOT_FOUND' });

      const deviceId = (
        await prisma.trackingSession.findUniqueOrThrow({ where: { id: sessionId } })
      ).deviceId;
      const pending = await invite(owner, deviceId, pendingInvitee.email);
      const pendingSocket = connect(pendingInvitee);
      await connected(pendingSocket);
      expect(await subscribe(pendingSocket, pending.id)).toEqual({
        ok: false,
        code: 'SESSION_NOT_ACTIVE',
      });

      const viewerGot = collect<SessionLocationEvent>(viewerSocket, SHARING_SOCKET.events.location);
      const strangerGot = collect(strangerSocket, SHARING_SOCKET.events.location);
      const body = point();
      await owner.client.post(`/v1/sessions/${sessionId}/points`, body);
      await owner.client.post(`/v1/sessions/${sessionId}/points`, body); // duplicate
      await wait(400);
      expect(viewerGot).toHaveLength(1);
      expect(viewerGot[0]).toMatchObject({ sessionId, ...ACCRA, accuracyM: 18 });
      expect(strangerGot).toHaveLength(0);
    });

    it('ends the stream on revoke and refuses to resubscribe', async () => {
      const { owner, viewer, sessionId } = await activeSession();
      const socket = connect(viewer);
      await connected(socket);
      await subscribe(socket, sessionId);
      const ended = collect<SessionEndedEvent>(socket, SHARING_SOCKET.events.ended);
      const locations = collect(socket, SHARING_SOCKET.events.location);

      await owner.client.post(`/v1/sessions/${sessionId}/revoke`);
      await wait(300);
      expect(ended).toEqual([{ sessionId, reason: 'OWNER_STOPPED' }]);
      expect(await subscribe(socket, sessionId)).toEqual({ ok: false, code: 'SESSION_NOT_ACTIVE' });
      expect(locations).toHaveLength(0);
    });

    it('ends the stream when cleanup expires the session', async () => {
      const { viewer, sessionId } = await activeSession();
      const socket = connect(viewer);
      await connected(socket);
      await subscribe(socket, sessionId);
      const ended = collect<SessionEndedEvent>(socket, SHARING_SOCKET.events.ended);
      await backdate(sessionId);
      await app.get(SharingCleanupService).runOnce();
      await wait(300);
      expect(ended).toEqual([{ sessionId, reason: 'EXPIRED' }]);
    });

    it('requires fresh authorization on reconnect and drops signed-out sockets', async () => {
      const { owner, viewer, sessionId } = await activeSession();
      await owner.client.post(`/v1/sessions/${sessionId}/points`, point());

      const first = connect(viewer);
      await connected(first);
      await subscribe(first, sessionId);
      first.disconnect();

      // Reconnect: a new handshake and a fresh subscription returning the REST-equivalent snapshot.
      const second = connect(viewer);
      await connected(second);
      const ack = await subscribe(second, sessionId);
      expect(ack).toMatchObject({ ok: true, status: 'ACTIVE', stale: false });
      expect(ack.ok && ack.latest).toMatchObject(ACCRA);

      const disconnected = new Promise<void>((resolve) => {
        second.once('disconnect', () => {
          resolve();
        });
      });
      const locations = collect(second, SHARING_SOCKET.events.location);
      const token = viewer.client.lastAccessToken;
      expect((await viewer.client.post('/v1/auth/logout')).status).toBe(204);

      // The next emit re-checks the sign-in: nothing is delivered and the socket is closed.
      await owner.client.post(`/v1/sessions/${sessionId}/points`, point());
      await disconnected;
      expect(locations).toHaveLength(0);

      const retry = io(`${baseUrl}${SHARING_SOCKET.namespace}`, {
        path: SHARING_SOCKET.path,
        addTrailingSlash: false,
        transports: ['websocket'],
        reconnection: false,
        forceNew: true,
        extraHeaders: { origin: TEST_APP_ORIGIN, cookie: `tgh_at=${token ?? ''}` },
      });
      open.push(retry);
      expect(await connectError(retry)).toBe('UNAUTHENTICATED');
    });

    it('stops delivery to a suspended account', async () => {
      const { owner, viewer, sessionId } = await activeSession();
      const socket = connect(viewer);
      await connected(socket);
      await subscribe(socket, sessionId);
      const locations = collect(socket, SHARING_SOCKET.events.location);
      await prisma.user.update({ where: { id: viewer.id }, data: { status: 'SUSPENDED' } });
      await owner.client.post(`/v1/sessions/${sessionId}/points`, point());
      await wait(400);
      expect(locations).toHaveLength(0);
      expect(socket.connected).toBe(false);
    });
  });
});
