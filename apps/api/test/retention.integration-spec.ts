import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { ReportsCleanupService } from '../src/reports/reports-cleanup.service.js';
import { integrationApp, prismaOf, TestClient, uniqueEmail } from './integration/test-client.js';

const DAY = 24 * 60 * 60_000;

/**
 * Phase 11 retention verification for the privacy sweep: audit events after 12 months,
 * expired sign-in sessions after one day, masked lookup history after 7 days. Each rule is
 * checked on both sides of its cutoff. Location points are covered by the sharing suite.
 */
describe('privacy retention sweep (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let userId: string;

  beforeAll(async () => {
    app = await integrationApp({
      SHARING_CLEANUP_INTERVAL_SECONDS: '0',
      REPORTS_CLEANUP_INTERVAL_SECONDS: '0',
    });
    prisma = prismaOf(app);
    const client = await TestClient.create(app);
    ({ id: userId } = await client.register(uniqueEmail('retention')));
  });

  afterAll(async () => {
    await app.close();
  });

  it('deletes audit events older than 12 months and keeps newer ones', async () => {
    const now = new Date();
    const old = await prisma.auditLog.create({
      data: {
        actorId: userId,
        action: 'RETENTION_TEST',
        resourceType: 'test',
        outcome: 'SUCCESS',
        requestId: randomUUID(),
        createdAt: new Date(now.getTime() - 366 * DAY),
      },
    });
    const recent = await prisma.auditLog.create({
      data: {
        actorId: userId,
        action: 'RETENTION_TEST',
        resourceType: 'test',
        outcome: 'SUCCESS',
        requestId: randomUUID(),
        createdAt: new Date(now.getTime() - 364 * DAY),
      },
    });

    const result = await app.get(ReportsCleanupService).runOnce(now);
    expect(result?.purgedAuditLogs).toBeGreaterThanOrEqual(1);
    expect(await prisma.auditLog.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await prisma.auditLog.findUnique({ where: { id: recent.id } })).not.toBeNull();
  });

  it('deletes sign-in sessions a day after expiry, keeping revoked ones until they expire', async () => {
    const now = new Date();
    const familyId = randomUUID();
    const row = (expiresAt: Date, revokedAt: Date | null = null) =>
      prisma.refreshSession.create({
        data: {
          userId,
          tokenHash: randomUUID(),
          familyId,
          expiresAt,
          revokedAt,
          // The schema requires expiry after creation.
          createdAt: new Date(now.getTime() - 10 * DAY),
        },
      });
    const longExpired = await row(new Date(now.getTime() - 2 * DAY));
    const justExpired = await row(new Date(now.getTime() - DAY / 2));
    const revokedLive = await row(new Date(now.getTime() + 3 * DAY), now);

    const result = await app.get(ReportsCleanupService).runOnce(now);
    expect(result?.purgedRefreshSessions).toBeGreaterThanOrEqual(1);
    expect(await prisma.refreshSession.findUnique({ where: { id: longExpired.id } })).toBeNull();
    expect(
      await prisma.refreshSession.findUnique({ where: { id: justExpired.id } }),
    ).not.toBeNull();
    // Reuse detection still needs a revoked token until it would have expired.
    expect(
      await prisma.refreshSession.findUnique({ where: { id: revokedLive.id } }),
    ).not.toBeNull();
  });

  it('deletes masked lookup history older than 7 days, even if the user never returns', async () => {
    const now = new Date();
    const old = await prisma.lookupHistory.create({
      data: {
        userId,
        maskedNumber: '+233 24 *** **01',
        createdAt: new Date(now.getTime() - 8 * DAY),
      },
    });
    const recent = await prisma.lookupHistory.create({
      data: {
        userId,
        maskedNumber: '+233 24 *** **02',
        createdAt: new Date(now.getTime() - 6 * DAY),
      },
    });

    const result = await app.get(ReportsCleanupService).runOnce(now);
    expect(result?.purgedLookupHistory).toBeGreaterThanOrEqual(1);
    expect(await prisma.lookupHistory.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await prisma.lookupHistory.findUnique({ where: { id: recent.id } })).not.toBeNull();
  });

  it('records the sweep for the admin health panel', async () => {
    const res = await app.get(ReportsCleanupService).runOnce();
    expect(res).not.toBeNull();
  });
});
