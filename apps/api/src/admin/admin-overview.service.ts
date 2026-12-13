import { Inject, Injectable } from '@nestjs/common';
import { SHARING_DURATION_MINUTES } from '@tracegh/constants';
import type { AdminOverviewDto, DashboardCountDto } from '@tracegh/types';
import { JobStatusService } from '../common/job-status.service.js';
import { DATABASE_HEALTH, type DatabaseHealth } from '../database/database-health.js';
import { AllocationService } from '../numbers/allocation.service.js';
import { utcDay } from '../numbers/lookup-history.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SharingGateway } from '../sharing/sharing.gateway.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const CHART_DAYS = 14;

export function durationLabel(minutes: number): string {
  return minutes < 60
    ? `${String(minutes)} min`
    : `${String(minutes / 60)} hour${minutes === 60 ? '' : 's'}`;
}

/**
 * Platform totals for admins (screen 20). Counts only: no names, emails, numbers or locations,
 * and nothing about who looked up what. Being an admin grants no access to shared locations.
 */
@Injectable()
export class AdminOverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly allocations: AllocationService,
    private readonly gateway: SharingGateway,
    private readonly jobs: JobStatusService,
    @Inject(DATABASE_HEALTH) private readonly database: DatabaseHealth,
  ) {}

  async overview(periodDays: 7 | 14 | 30, now = new Date()): Promise<AdminOverviewDto> {
    const since = new Date(now.getTime() - periodDays * DAY_MS);
    const today = utcDay(now);
    const yesterday = new Date(today.getTime() - DAY_MS);
    const chartStart = new Date(today.getTime() - (CHART_DAYS - 1) * DAY_MS);
    const threeDaysAgo = new Date(now.getTime() - 3 * DAY_MS);

    const [
      users,
      usersNew,
      usage,
      reportsPending,
      reportsOld,
      activeShares,
      devices,
      devicesNew,
      openDisputes,
      oldestDispute,
      reportsByStatus,
      pendingReports,
      openDisputeRows,
      sharesStarted,
      database,
      datasetVersion,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: { gte: since } } }),
      this.prisma.lookupDailyCount.groupBy({
        by: ['day'],
        where: { day: { gte: chartStart } },
        _sum: { lookups: true, scamChecks: true },
      }),
      this.prisma.fraudReport.count({ where: { status: 'PENDING' } }),
      this.prisma.fraudReport.count({
        where: { status: 'PENDING', createdAt: { lt: threeDaysAgo } },
      }),
      this.prisma.trackingSession.count({ where: { status: 'ACTIVE', expiresAt: { gt: now } } }),
      this.prisma.registeredDevice.count({
        where: { revokedAt: null, enrollmentCredentialHash: { not: null } },
      }),
      this.prisma.registeredDevice.count({
        where: { revokedAt: null, enrolledAt: { gte: since } },
      }),
      this.prisma.reportDispute.count({ where: { status: 'OPEN' } }),
      this.prisma.reportDispute.findFirst({
        where: { status: 'OPEN' },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
      this.prisma.fraudReport.groupBy({
        by: ['status'],
        where: { createdAt: { gte: since } },
        _count: { _all: true },
      }),
      this.prisma.fraudReport.findMany({
        where: { status: 'PENDING' },
        select: { createdAt: true, reReviewRequestedAt: true },
      }),
      this.prisma.reportDispute.findMany({
        where: { status: 'OPEN' },
        select: { createdAt: true },
      }),
      this.prisma.trackingSession.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true, expiresAt: true },
      }),
      this.database.check(),
      this.allocations.currentDatasetVersion(now),
    ]);

    const perDay = new Map(
      usage.map((row) => [
        row.day.toISOString().slice(0, 10),
        (row._sum.lookups ?? 0) + (row._sum.scamChecks ?? 0),
      ]),
    );
    const lookupsPerDay = Array.from({ length: CHART_DAYS }, (_, i) => {
      const day = new Date(chartStart.getTime() + i * DAY_MS).toISOString().slice(0, 10);
      return { day, count: perDay.get(day) ?? 0 };
    });
    const dayKey = (d: Date): string => d.toISOString().slice(0, 10);

    const statusCount = new Map(reportsByStatus.map((row) => [row.status, row._count._all]));
    const statuses: DashboardCountDto[] = [
      { key: 'PENDING', label: 'Pending', count: statusCount.get('PENDING') ?? 0 },
      { key: 'APPROVED', label: 'Approved', count: statusCount.get('APPROVED') ?? 0 },
      { key: 'REJECTED', label: 'Not approved', count: statusCount.get('REJECTED') ?? 0 },
      { key: 'WITHDRAWN', label: 'Withdrawn', count: statusCount.get('WITHDRAWN') ?? 0 },
    ];

    // Queue age: a re-review counts from when it was requested.
    const ages = [
      ...pendingReports.map(
        (r) => now.getTime() - (r.reReviewRequestedAt ?? r.createdAt).getTime(),
      ),
      ...openDisputeRows.map((d) => now.getTime() - d.createdAt.getTime()),
    ];
    const queueAge: DashboardCountDto[] = [
      { key: 'UNDER_24H', label: 'Under 24 h', count: ages.filter((a) => a < 24 * HOUR_MS).length },
      {
        key: 'ONE_TO_THREE_DAYS',
        label: '1 to 3 days',
        count: ages.filter((a) => a >= 24 * HOUR_MS && a <= 3 * DAY_MS).length,
      },
      {
        key: 'OVER_3_DAYS',
        label: 'Over 3 days',
        count: ages.filter((a) => a > 3 * DAY_MS).length,
      },
    ];

    const durations = new Map<number, number>();
    for (const s of sharesStarted) {
      const minutes = Math.round((s.expiresAt.getTime() - s.createdAt.getTime()) / 60_000);
      // Snap to the nearest allowed length (sessions are created with exactly one of them).
      const nearest = SHARING_DURATION_MINUTES.reduce((best, m) =>
        Math.abs(m - minutes) < Math.abs(best - minutes) ? m : best,
      );
      durations.set(nearest, (durations.get(nearest) ?? 0) + 1);
    }

    return {
      periodDays,
      generatedAt: now.toISOString(),
      kpis: {
        users,
        usersNewInPeriod: usersNew,
        lookupsToday: perDay.get(dayKey(today)) ?? 0,
        lookupsYesterday: perDay.get(dayKey(yesterday)) ?? 0,
        reportsPending,
        reportsPendingOverThreeDays: reportsOld,
        activeShares,
        enrolledDevices: devices,
        devicesNewInPeriod: devicesNew,
        openDisputes,
        oldestOpenDisputeAt: oldestDispute?.createdAt.toISOString() ?? null,
      },
      lookupsPerDay,
      reportsByStatus: statuses,
      queueAge,
      sharesByDuration: SHARING_DURATION_MINUTES.map((m) => ({
        key: String(m),
        label: durationLabel(m),
        count: durations.get(m) ?? 0,
      })),
      health: {
        api: 'up',
        database,
        liveUpdates: this.gateway.ready ? 'up' : 'down',
        datasetVersion,
        lastCleanupAt: this.jobs.lastCleanupAt?.toISOString() ?? null,
      },
    };
  }
}
