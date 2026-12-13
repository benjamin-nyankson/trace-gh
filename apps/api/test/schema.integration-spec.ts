import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { integrationApp, prismaOf, uniqueEmail } from './integration/test-client.js';

/** Synthetic coordinates only (central Accra area); never real location data. */
const SYNTHETIC_POINT = { latitude: 5.6037, longitude: -0.187, accuracyM: 25 };

describe('schema constraints and deletion behaviour (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await integrationApp();
    prisma = prismaOf(app);
  });

  afterAll(async () => {
    await app.close();
  });

  async function fixture(): Promise<{ userId: string; deviceId: string; sessionId: string }> {
    const user = await prisma.user.create({
      data: { email: uniqueEmail('schema'), displayName: 'Schema Test' },
    });
    const device = await prisma.registeredDevice.create({
      data: { ownerId: user.id, label: 'Synthetic phone' },
    });
    const session = await prisma.trackingSession.create({
      data: {
        ownerId: user.id,
        deviceId: device.id,
        expiresAt: new Date(Date.now() + 15 * 60_000),
        inviteExpiresAt: new Date(Date.now() + 10 * 60_000),
      },
    });
    return { userId: user.id, deviceId: device.id, sessionId: session.id };
  }

  it('rejects emails that are not normalised', async () => {
    await expect(
      prisma.user.create({ data: { email: 'Mixed.Case@Example.test', displayName: 'X' } }),
    ).rejects.toThrow();
  });

  it.each([
    ['latitude above 90', { latitude: 90.5 }],
    ['latitude below -90', { latitude: -91 }],
    ['longitude above 180', { longitude: 180.1 }],
    ['negative accuracy', { accuracyM: -1 }],
  ])('rejects a location point with %s', async (_label, override) => {
    const { deviceId, sessionId } = await fixture();
    await expect(
      prisma.locationPoint.create({
        data: {
          ...SYNTHETIC_POINT,
          ...override,
          sessionId,
          deviceId,
          capturedAt: new Date(),
          clientEventId: 'evt-1',
        },
      }),
    ).rejects.toThrow();
  });

  it('enforces idempotency of (sessionId, clientEventId)', async () => {
    const { deviceId, sessionId } = await fixture();
    const point = {
      ...SYNTHETIC_POINT,
      sessionId,
      deviceId,
      capturedAt: new Date(),
      clientEventId: 'evt-dup',
    };
    await prisma.locationPoint.create({ data: point });
    await expect(prisma.locationPoint.create({ data: point })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('rejects sessions that expire before creation or after 24 hours', async () => {
    const { userId, deviceId } = await fixture();
    await expect(
      prisma.trackingSession.create({
        data: {
          ownerId: userId,
          deviceId,
          expiresAt: new Date(Date.now() - 60_000),
          inviteExpiresAt: new Date(Date.now() + 10 * 60_000),
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.trackingSession.create({
        data: {
          ownerId: userId,
          deviceId,
          expiresAt: new Date(Date.now() + 25 * 3_600_000),
          inviteExpiresAt: new Date(Date.now() + 10 * 60_000),
        },
      }),
    ).rejects.toThrow();
  });

  it('defaults location history to disabled', async () => {
    const { sessionId } = await fixture();
    const session = await prisma.trackingSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(session.historyEnabled).toBe(false);
    expect(session.status).toBe('PENDING');
  });

  it('keeps consent records append-only but allows actor pseudonymisation on account deletion', async () => {
    const owner = await fixture();
    const viewer = await prisma.user.create({
      data: { email: uniqueEmail('viewer'), displayName: 'Viewer' },
    });
    const record = await prisma.consentRecord.create({
      data: {
        sessionId: owner.sessionId,
        actorId: viewer.id,
        action: 'GRANT',
        policyVersion: 'test-policy-1',
        scope: 'location:latest',
      },
    });

    await expect(
      prisma.consentRecord.update({ where: { id: record.id }, data: { action: 'REVOKE' } }),
    ).rejects.toThrow(/append-only/);
    await expect(
      prisma.consentRecord.update({ where: { id: record.id }, data: { actorId: owner.userId } }),
    ).rejects.toThrow(/append-only/);

    await prisma.user.delete({ where: { id: viewer.id } });
    const after = await prisma.consentRecord.findUniqueOrThrow({ where: { id: record.id } });
    expect(after.actorId).toBeNull();
    expect(after.action).toBe('GRANT');
  });

  it('cascades owned data and pseudonymises shared records when a user is deleted', async () => {
    const { userId, deviceId, sessionId } = await fixture();
    const report = await prisma.fraudReport.create({
      data: {
        reference: 'RPT-TEST-01',
        reporterId: userId,
        numberKey: 'synthetic-hmac-key',
        maskedNumber: '+233 ** *** 0000',
        category: 'OTHER',
        description: 'Synthetic report',
      },
    });
    await prisma.auditLog.create({
      data: {
        actorId: userId,
        action: 'TEST',
        resourceType: 'Test',
        outcome: 'SUCCESS',
        requestId: 'req-test-0001',
      },
    });

    await prisma.user.delete({ where: { id: userId } });

    expect(await prisma.registeredDevice.findUnique({ where: { id: deviceId } })).toBeNull();
    expect(await prisma.trackingSession.findUnique({ where: { id: sessionId } })).toBeNull();
    const kept = await prisma.fraudReport.findUniqueOrThrow({ where: { id: report.id } });
    expect(kept.reporterId).toBeNull();
    expect(await prisma.auditLog.count({ where: { actorId: userId } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { requestId: 'req-test-0001' } })).toBe(1);
  });

  it('allows one open lost-device incident per device and a consistent resolution', async () => {
    const { userId, deviceId } = await fixture();
    const open = await prisma.lostDeviceReport.create({ data: { ownerId: userId, deviceId } });
    await expect(
      prisma.lostDeviceReport.create({ data: { ownerId: userId, deviceId } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    // RESOLVED needs a resolution time; OPEN can't carry one.
    await expect(
      prisma.lostDeviceReport.update({ where: { id: open.id }, data: { status: 'RESOLVED' } }),
    ).rejects.toThrow();
    await expect(
      prisma.lostDeviceReport.update({ where: { id: open.id }, data: { resolutionNote: 'Found' } }),
    ).rejects.toThrow();
    await prisma.lostDeviceReport.update({
      where: { id: open.id },
      data: { status: 'RESOLVED', resolvedAt: new Date() },
    });
    // Once resolved, a new incident for the same device is allowed.
    await prisma.lostDeviceReport.create({ data: { ownerId: userId, deviceId } });
    await expect(
      prisma.lostDeviceReport.create({
        data: {
          ownerId: userId,
          deviceId,
          status: 'RESOLVED',
          resolvedAt: new Date(),
          notes: 'x'.repeat(1001),
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.registeredDevice.update({
        where: { id: deviceId },
        data: { platformLabel: 'x'.repeat(41) },
      }),
    ).rejects.toThrow();
  });

  it('enforces report lifecycle, category, region and one pending report per number', async () => {
    const { userId } = await fixture();
    let n = 0;
    const base = () => {
      n += 1;
      return {
        reference: `RPT-SCHM-${String(n).padStart(2, '0')}`,
        reporterId: userId,
        numberKey: 'synthetic-schema-key',
        maskedNumber: '+233 24 *** **00',
        category: 'OTHER',
        description: 'Synthetic schema report',
      };
    };
    await prisma.fraudReport.create({ data: base() });
    // A second pending report on the same number by the same reporter.
    await expect(prisma.fraudReport.create({ data: base() })).rejects.toMatchObject({
      code: 'P2002',
    });
    await expect(
      prisma.fraudReport.create({ data: { ...base(), numberKey: 'k2', category: 'SCAMMER' } }),
    ).rejects.toThrow();
    await expect(
      prisma.fraudReport.create({ data: { ...base(), numberKey: 'k3', regionCode: 'GH-XX' } }),
    ).rejects.toThrow();
    // Approved needs a review time; withdrawn must have no text.
    await expect(
      prisma.fraudReport.create({ data: { ...base(), numberKey: 'k4', status: 'APPROVED' } }),
    ).rejects.toThrow();
    await expect(
      prisma.fraudReport.create({
        data: { ...base(), numberKey: 'k5', status: 'WITHDRAWN', withdrawnAt: new Date() },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.fraudReport.create({ data: { ...base(), numberKey: 'k6', description: null } }),
    ).rejects.toThrow();
    const withdrawn = await prisma.fraudReport.create({
      data: {
        ...base(),
        numberKey: 'k7',
        status: 'WITHDRAWN',
        withdrawnAt: new Date(),
        description: null,
      },
    });
    expect(withdrawn.description).toBeNull();
  });

  it('requires a reason and time on decided disputes and one open dispute per number', async () => {
    const { userId } = await fixture();
    const dispute = (reference: string) => ({
      reference,
      requesterId: userId,
      numberKey: 'synthetic-dispute-key',
      maskedNumber: '+233 24 *** **00',
      reason: 'Synthetic dispute statement',
    });
    const open = await prisma.reportDispute.create({ data: dispute('DSP-SCHM-01') });
    await expect(
      prisma.reportDispute.create({ data: dispute('DSP-SCHM-02') }),
    ).rejects.toMatchObject({
      code: 'P2002',
    });
    await expect(
      prisma.reportDispute.update({ where: { id: open.id }, data: { status: 'UPHELD' } }),
    ).rejects.toThrow();
    await expect(
      prisma.reportDispute.update({
        where: { id: open.id },
        data: { status: 'UPHELD', resolvedAt: new Date(), decisionReason: 'Synthetic reason' },
      }),
    ).resolves.toMatchObject({ status: 'UPHELD' });
    await expect(
      prisma.lookupHistory.create({
        data: { userId, maskedNumber: '+233 24 *** **00', kind: 'BULK' },
      }),
    ).rejects.toThrow();
  });

  it('keeps synthetic lab tables unlinked from real devices', async () => {
    const columns = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_name IN ('simulated_devices', 'simulated_towers', 'simulation_scenarios')`;
    const names = columns.map((c) => c.column_name);
    expect(names).not.toContain('deviceId');
    expect(names).not.toContain('sessionId');
  });
});
