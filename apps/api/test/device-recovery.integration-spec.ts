import type { NestExpressApplication } from '@nestjs/platform-express';
import type { DeviceDto, DeviceRecoveryDto, LostDeviceIncidentDto } from '@tracegh/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  integrationApp,
  PASSWORD,
  prismaOf,
  TestClient,
  uniqueEmail,
} from './integration/test-client.js';

// Synthetic coordinates only (rounded points in central Accra); no real location fixtures.
const ACCRA = { latitude: 5.6037, longitude: -0.187 };
const HOUR = 60 * 60_000;
const RETENTION_HOURS = 168;
const CHROME_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

interface Account {
  client: TestClient;
  id: string;
  email: string;
}

let lastCapture = 0;
let eventCounter = 0;
function point(): Record<string, unknown> {
  lastCapture = Math.max(Date.now(), lastCapture + 1);
  eventCounter += 1;
  return {
    ...ACCRA,
    accuracyM: 25,
    capturedAt: new Date(lastCapture).toISOString(),
    clientEventId: `rec-${String(Date.now())}-${String(eventCounter)}`,
  };
}

describe('device recovery (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;

  async function account(name = 'Test User'): Promise<Account> {
    const client = await TestClient.create(app);
    const email = uniqueEmail('recover');
    const { id } = await client.register(email, name);
    await prisma.user.update({ where: { id }, data: { verifiedAt: new Date() } });
    return { client, id, email };
  }

  /** Enrolls the account's own browser (the test client keeps the device cookie). */
  async function enroll(owner: Account, label = 'Synthetic phone'): Promise<string> {
    const start = await owner.client.post('/v1/devices', { label });
    expect(start.status).toBe(201);
    const id: string = start.body.data.device.id;
    const res = await owner.client.post(
      `/v1/devices/${id}/enroll`,
      { code: start.body.data.code },
      { 'User-Agent': CHROME_ANDROID },
    );
    expect(res.status).toBe(200);
    return id;
  }

  async function share(
    owner: Account,
    viewer: Account,
    deviceId: string,
    historyEnabled: boolean,
  ): Promise<string> {
    const created = await owner.client.post('/v1/sessions', {
      deviceId,
      viewerEmail: viewer.email,
      durationMinutes: 60,
      historyEnabled,
    });
    expect(created.status).toBe(201);
    const id: string = created.body.data.id;
    expect((await owner.client.post(`/v1/sessions/${id}/grant`, { confirm: true })).status).toBe(
      200,
    );
    expect(
      (await viewer.client.post(`/v1/sessions/${id}/accept`, { confirmScope: true })).status,
    ).toBe(200);
    return id;
  }

  async function upload(owner: Account, sessionId: string): Promise<void> {
    const res = await owner.client.post(`/v1/sessions/${sessionId}/points`, point());
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ACCEPTED');
  }

  async function recovery(owner: Account, deviceId: string): Promise<DeviceRecoveryDto> {
    const res = await owner.client.get(`/v1/devices/${deviceId}/recovery`);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    return res.body.data as DeviceRecoveryDto;
  }

  async function openIncident(owner: Account, deviceId: string): Promise<LostDeviceIncidentDto> {
    const res = await owner.client.post('/v1/lost-devices', {
      deviceId,
      notes: 'Left on a trotro.',
    });
    expect(res.status).toBe(201);
    return res.body.data as LostDeviceIncidentDto;
  }

  beforeAll(async () => {
    app = await integrationApp({
      SHARING_CLEANUP_INTERVAL_SECONDS: '0',
      SHARING_MIN_POINT_INTERVAL_SECONDS: '0',
      RETENTION_HOURS: String(RETENTION_HOURS),
    });
    prisma = prismaOf(app);
  });

  afterAll(async () => {
    await app.close();
  });

  // ---- own-device list -------------------------------------------------------------------

  describe('own-device list', () => {
    it('shows the coarse platform, open sessions and accepted viewer, never raw user agent', async () => {
      const owner = await account('Kofi Test');
      const viewer = await account('Ama Test');
      const deviceId = await enroll(owner, 'Galaxy A14');
      await share(owner, viewer, deviceId, false);

      const list = await owner.client.get('/v1/devices');
      expect(list.status).toBe(200);
      const device = (list.body.data as DeviceDto[]).find((d) => d.id === deviceId);
      expect(device).toMatchObject({
        platformLabel: 'Chrome on Android',
        isThisDevice: true,
        openSessionCount: 1,
        sharingWith: ['Ama Test'],
      });
      expect(JSON.stringify(list.body)).not.toContain('Mozilla');
      const row = await prisma.registeredDevice.findUniqueOrThrow({ where: { id: deviceId } });
      expect(row.platformLabel).toBe('Chrome on Android');
    });

    it('only the owner sees or changes a device; admin role grants nothing', async () => {
      const owner = await account();
      const deviceId = await enroll(owner);
      const other = await account();
      const admin = await account();
      await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });

      for (const stranger of [other, admin]) {
        const list = await stranger.client.get('/v1/devices');
        expect((list.body.data as DeviceDto[]).some((d) => d.id === deviceId)).toBe(false);
        expect((await stranger.client.get(`/v1/devices/${deviceId}/recovery`)).status).toBe(404);
        expect(
          (await stranger.client.patch(`/v1/devices/${deviceId}`, { label: 'Mine now' })).status,
        ).toBe(404);
        expect((await stranger.client.delete(`/v1/devices/${deviceId}`)).status).toBe(404);
        expect(
          (await stranger.client.post('/v1/lost-devices', { deviceId, notes: 'x' })).status,
        ).toBe(404);
      }
      const row = await prisma.registeredDevice.findUniqueOrThrow({ where: { id: deviceId } });
      expect(row.label).toBe('Synthetic phone');
      expect(row.revokedAt).toBeNull();
    });

    it('renames a device but refuses phone numbers and revoked devices', async () => {
      const owner = await account();
      const deviceId = await enroll(owner);
      const renamed = await owner.client.patch(`/v1/devices/${deviceId}`, {
        label: ' Work laptop ',
      });
      expect(renamed.status).toBe(200);
      expect(renamed.body.data.label).toBe('Work laptop');

      const withNumber = await owner.client.patch(`/v1/devices/${deviceId}`, {
        label: 'Kofi 024 123 4567',
      });
      expect(withNumber.status).toBe(400);
      expect(withNumber.body.code).toBe('VALIDATION_FAILED');
      expect((await owner.client.post('/v1/devices', { label: '+233241234567' })).status).toBe(400);
      expect((await owner.client.patch(`/v1/devices/${deviceId}`, { label: '' })).status).toBe(400);

      expect((await owner.client.delete(`/v1/devices/${deviceId}`)).status).toBe(204);
      expect((await owner.client.patch(`/v1/devices/${deviceId}`, { label: 'Again' })).status).toBe(
        409,
      );
    });

    it("records last seen only for this browser's own enrolled device", async () => {
      const owner = await account();
      const deviceId = await enroll(owner);
      const longAgo = new Date(Date.now() - 3 * 24 * HOUR);
      await prisma.registeredDevice.update({
        where: { id: deviceId },
        data: { lastSeenAt: longAgo },
      });

      const seen = await owner.client.post('/v1/devices/current/seen');
      expect(seen.status).toBe(200);
      expect(seen.body.data.id).toBe(deviceId);
      const after = await prisma.registeredDevice.findUniqueOrThrow({ where: { id: deviceId } });
      expect(after.lastSeenAt?.getTime()).toBeGreaterThan(longAgo.getTime());

      // A browser of another account (no credential for that account) changes nothing.
      const other = await account();
      const none = await other.client.post('/v1/devices/current/seen');
      expect(none.status).toBe(200);
      expect(none.body.data).toBeNull();
    });
  });

  // ---- revoke ----------------------------------------------------------------------------

  describe('revoke', () => {
    it('ends sharing at once and a revoked device can no longer upload', async () => {
      const owner = await account();
      const viewer = await account('Ama Test');
      const deviceId = await enroll(owner);
      const sessionId = await share(owner, viewer, deviceId, true);
      await upload(owner, sessionId);
      const before = await prisma.locationPoint.count({ where: { deviceId } });

      expect((await owner.client.delete(`/v1/devices/${deviceId}`)).status).toBe(204);

      const refused = await owner.client.post(`/v1/sessions/${sessionId}/points`, point());
      expect(refused.status).toBeGreaterThanOrEqual(400);
      expect(await prisma.locationPoint.count({ where: { deviceId } })).toBe(before);
      const viewerView = await viewer.client.get(`/v1/sessions/${sessionId}/location`);
      expect(viewerView.body.data).toMatchObject({ status: 'REVOKED', point: null });

      const list = await owner.client.get('/v1/devices');
      const device = (list.body.data as DeviceDto[]).find((d) => d.id === deviceId);
      expect(device).toMatchObject({ status: 'REVOKED', openSessionCount: 0, sharingWith: [] });
      // Kept history stays until it expires (the owner can still see the last point).
      expect((await recovery(owner, deviceId)).lastPoint.state).toBe('AVAILABLE');
    });
  });

  // ---- last recorded point -----------------------------------------------------------------

  describe('last recorded point', () => {
    it('is NONE for a device that never shared', async () => {
      const owner = await account();
      const deviceId = await enroll(owner);
      const data = await recovery(owner, deviceId);
      expect(data.lastPoint).toEqual({
        state: 'NONE',
        point: null,
        keptUntil: null,
        removedAt: null,
        fromOpenSession: false,
      });
      expect(data.retentionHours).toBe(RETENTION_HOURS);
    });

    it('shows a live-only point only while its session is open, then NONE', async () => {
      const owner = await account();
      const viewer = await account();
      const deviceId = await enroll(owner);
      const sessionId = await share(owner, viewer, deviceId, false);
      await upload(owner, sessionId);

      const open = await recovery(owner, deviceId);
      expect(open.lastPoint).toMatchObject({ state: 'AVAILABLE', fromOpenSession: true });
      expect(open.lastPoint.point).toMatchObject(ACCRA);

      expect((await owner.client.post(`/v1/sessions/${sessionId}/revoke`, {})).status).toBe(200);
      expect((await recovery(owner, deviceId)).lastPoint.state).toBe('NONE');
    });

    it('hides a live-only point once its session has expired, even before cleanup runs', async () => {
      const owner = await account();
      const viewer = await account();
      const deviceId = await enroll(owner);
      const sessionId = await share(owner, viewer, deviceId, false);
      await upload(owner, sessionId);
      const now = Date.now();
      await prisma.trackingSession.update({
        where: { id: sessionId },
        data: {
          createdAt: new Date(now - 2 * HOUR),
          inviteExpiresAt: new Date(now - 2 * HOUR + 60_000),
          expiresAt: new Date(now - HOUR),
        },
      });
      expect((await recovery(owner, deviceId)).lastPoint.state).toBe('NONE');
    });

    it('keeps an opted-in point after the session ends, until the retention limit', async () => {
      const owner = await account();
      const viewer = await account();
      const deviceId = await enroll(owner);
      const sessionId = await share(owner, viewer, deviceId, true);
      await upload(owner, sessionId);
      expect((await owner.client.post(`/v1/sessions/${sessionId}/revoke`, {})).status).toBe(200);

      const kept = await recovery(owner, deviceId);
      expect(kept.lastPoint.state).toBe('AVAILABLE');
      expect(kept.lastPoint.fromOpenSession).toBe(false);
      const captured = Date.parse(kept.lastPoint.point?.capturedAt ?? '');
      expect(Date.parse(kept.lastPoint.keptUntil ?? '')).toBe(captured + RETENTION_HOURS * HOUR);
      // The viewer's access ended with the session.
      expect((await viewer.client.get(`/v1/devices/${deviceId}/recovery`)).status).toBe(404);
    });

    it('reports EXPIRED once the kept point passes the limit, without returning it', async () => {
      const owner = await account();
      const viewer = await account();
      const deviceId = await enroll(owner);
      const sessionId = await share(owner, viewer, deviceId, true);
      await upload(owner, sessionId);
      expect((await owner.client.post(`/v1/sessions/${sessionId}/revoke`, {})).status).toBe(200);

      const old = new Date(Date.now() - (RETENTION_HOURS + 24) * HOUR);
      await prisma.locationPoint.updateMany({ where: { deviceId }, data: { capturedAt: old } });
      await prisma.registeredDevice.update({
        where: { id: deviceId },
        data: { lastKeptPointAt: old },
      });

      const expired = await recovery(owner, deviceId);
      expect(expired.lastPoint).toMatchObject({ state: 'EXPIRED', point: null, keptUntil: null });
      expect(Date.parse(expired.lastPoint.removedAt ?? '')).toBe(
        old.getTime() + RETENTION_HOURS * HOUR,
      );
    });
  });

  // ---- lost-device incidents ---------------------------------------------------------------

  describe('lost-device incidents', () => {
    it('opens one incident per device with a timeline, for own enrolled devices only', async () => {
      const owner = await account();
      const deviceId = await enroll(owner);
      const incident = await openIncident(owner, deviceId);
      expect(incident).toMatchObject({
        status: 'OPEN',
        notes: 'Left on a trotro.',
        device: { id: deviceId, platformLabel: 'Chrome on Android', revoked: false },
        resolvedAt: null,
      });
      expect(incident.timeline.map((e) => e.type)).toEqual(['LAST_SEEN', 'OPENED']);

      expect((await owner.client.post('/v1/lost-devices', { deviceId })).status).toBe(409);

      const pending = await owner.client.post('/v1/devices', { label: 'Never enrolled' });
      expect(
        (await owner.client.post('/v1/lost-devices', { deviceId: pending.body.data.device.id }))
          .status,
      ).toBe(409);
    });

    it('never takes a phone number or other identifiers', async () => {
      const owner = await account();
      const deviceId = await enroll(owner);
      const res = await owner.client.post('/v1/lost-devices', {
        deviceId,
        phoneNumber: '+233241234567',
      });
      expect(res.status).toBe(400);
      expect(
        (await owner.client.post('/v1/lost-devices', { phoneNumber: '+233241234567' })).status,
      ).toBe(400);
      expect(await prisma.lostDeviceReport.count({ where: { ownerId: owner.id } })).toBe(0);
    });

    it('resolves, reopens and keeps only one open incident per device', async () => {
      const owner = await account();
      const deviceId = await enroll(owner);
      const first = await openIncident(owner, deviceId);

      const noStatus = await owner.client.patch(`/v1/lost-devices/${first.id}`, {
        resolutionNote: 'Found',
      });
      expect(noStatus.status).toBe(400);

      const resolved = await owner.client.patch(`/v1/lost-devices/${first.id}`, {
        status: 'RESOLVED',
        resolutionNote: 'Found, returned by the driver',
      });
      expect(resolved.status).toBe(200);
      expect(resolved.body.data.status).toBe('RESOLVED');
      const timeline = resolved.body.data.timeline as unknown[];
      expect(timeline[timeline.length - 1]).toMatchObject({
        type: 'RESOLVED',
        note: 'Found, returned by the driver',
      });

      const second = await openIncident(owner, deviceId);
      const clash = await owner.client.patch(`/v1/lost-devices/${first.id}`, { status: 'OPEN' });
      expect(clash.status).toBe(409);

      await owner.client.patch(`/v1/lost-devices/${second.id}`, { status: 'RESOLVED' });
      const reopened = await owner.client.patch(`/v1/lost-devices/${first.id}`, {
        status: 'OPEN',
        notes: '',
      });
      expect(reopened.status).toBe(200);
      expect(reopened.body.data).toMatchObject({
        status: 'OPEN',
        resolvedAt: null,
        resolutionNote: null,
        notes: null,
      });

      const list = await owner.client.get('/v1/lost-devices');
      expect((list.body.data as LostDeviceIncidentDto[]).map((i) => i.id)).toEqual([
        first.id,
        second.id,
      ]);
    });

    it('keeps incidents private to the owner, admins included', async () => {
      const owner = await account();
      const deviceId = await enroll(owner);
      const incident = await openIncident(owner, deviceId);
      const other = await account();
      const admin = await account();
      await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });

      for (const stranger of [other, admin]) {
        expect((await stranger.client.get('/v1/lost-devices')).body.data).toEqual([]);
        expect((await stranger.client.get(`/v1/lost-devices/${incident.id}`)).status).toBe(404);
        expect(
          (await stranger.client.patch(`/v1/lost-devices/${incident.id}`, { status: 'RESOLVED' }))
            .status,
        ).toBe(404);
        expect(
          (await stranger.client.post(`/v1/lost-devices/${incident.id}/export`, {})).status,
        ).toBe(404);
      }
    });
  });

  // ---- safe export -------------------------------------------------------------------------

  describe('safe export', () => {
    it('leaves the location out unless asked, and includes it only while retained', async () => {
      const owner = await account();
      const viewer = await account();
      const deviceId = await enroll(owner);
      const sessionId = await share(owner, viewer, deviceId, true);
      await upload(owner, sessionId);
      expect((await owner.client.post(`/v1/sessions/${sessionId}/revoke`, {})).status).toBe(200);
      const incident = await openIncident(owner, deviceId);

      const plain = await owner.client.post(`/v1/lost-devices/${incident.id}/export`, {});
      expect(plain.status).toBe(200);
      expect(plain.headers['cache-control']).toBe('no-store');
      expect(plain.body.data).toMatchObject({
        timeZone: 'Africa/Accra',
        lastLocation: null,
        locationIncluded: false,
      });
      const plainTimeline = plain.body.data.incident.timeline as { type: string }[];
      expect(plainTimeline.map((e) => e.type)).toContain('LAST_POINT');
      expect(JSON.stringify(plain.body)).not.toContain(String(ACCRA.latitude));

      const withLocation = await owner.client.post(`/v1/lost-devices/${incident.id}/export`, {
        includeLocation: true,
      });
      expect(withLocation.body.data.locationIncluded).toBe(true);
      expect(withLocation.body.data.lastLocation).toMatchObject({ ...ACCRA, accuracyM: 25 });

      const old = new Date(Date.now() - (RETENTION_HOURS + 1) * HOUR);
      await prisma.locationPoint.updateMany({ where: { deviceId }, data: { capturedAt: old } });
      const expired = await owner.client.post(`/v1/lost-devices/${incident.id}/export`, {
        includeLocation: true,
      });
      expect(expired.body.data).toMatchObject({ lastLocation: null, locationIncluded: false });

      const audits = await prisma.auditLog.findMany({
        where: { action: 'LOST_DEVICE_EXPORTED', resourceId: incident.id },
      });
      expect(audits).toHaveLength(3);
      expect(JSON.stringify(audits)).not.toContain('trotro');
    });

    it('includes incidents in the account data export', async () => {
      const owner = await account();
      const deviceId = await enroll(owner);
      await openIncident(owner, deviceId);
      const exported = await owner.client.post('/v1/me/export', { password: PASSWORD });
      expect(exported.status).toBe(200);
      expect(exported.body.data.lostDeviceReports).toEqual([
        expect.objectContaining({ deviceId, status: 'OPEN', notes: 'Left on a trotro.' }),
      ]);
      expect(exported.body.data.devices[0]).toMatchObject({ platformLabel: 'Chrome on Android' });
    });
  });
});
