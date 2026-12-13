import { Injectable } from '@nestjs/common';
import {
  PROPOSED_AGGREGATE_SUPPRESSION_MIN,
  REPORT_CATEGORIES,
  REPORT_SIGNAL_LABELS,
  type ReportSignalLabel,
} from '@tracegh/constants';
import type {
  DashboardActivityDto,
  DashboardCountDto,
  DashboardDto,
  DashboardKpisDto,
} from '@tracegh/types';
import { AllocationService } from '../numbers/allocation.service.js';
import { utcDay } from '../numbers/lookup-history.service.js';
import { countingWhere, distinctByReporter } from '../numbers/report-signal.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVITY_LIMIT = 8;

export const SIGNAL_LABELS: Record<ReportSignalLabel, string> = {
  NO_REPORTS: 'No reports',
  LIMITED_REPORTS: 'Limited reports',
  MULTIPLE_MODERATED_REPORTS: 'Multiple moderated reports',
  UNAVAILABLE: 'Unavailable',
};

function signalLabel(value: string | null): string | null {
  return value && value in SIGNAL_LABELS ? SIGNAL_LABELS[value as ReportSignalLabel] : null;
}

const CATEGORY_LABEL = new Map<string, string>(REPORT_CATEGORIES.map((c) => [c.code, c.label]));

/**
 * Overview figures (screen 05). Every personal figure is scoped to the caller's own rows; the
 * only platform-wide figure is moderated report categories, with small totals hidden. Nothing
 * is invented: an account with no data gets zeros and empty lists.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly allocations: AllocationService,
  ) {}

  async forUser(userId: string, now = new Date()): Promise<DashboardDto> {
    const [kpis, activity, history, categories, datasetVersion] = await Promise.all([
      this.kpis(userId, now),
      this.activity(userId),
      this.prisma.lookupHistory.findMany({
        where: { userId, createdAt: { gte: new Date(now.getTime() - 7 * DAY_MS) } },
        select: { kind: true, originalProvider: true, reportLabel: true },
      }),
      this.categories(now),
      this.allocations.currentDatasetVersion(now),
    ]);

    const allocation = new Map<string, number>();
    const signals = new Map<string, number>();
    for (const row of history) {
      if (row.kind === 'LOOKUP') {
        const name = row.originalProvider ?? 'Unknown';
        allocation.set(name, (allocation.get(name) ?? 0) + 1);
      }
      if (row.reportLabel) {
        signals.set(row.reportLabel, (signals.get(row.reportLabel) ?? 0) + 1);
      }
    }

    return {
      generatedAt: now.toISOString(),
      kpis,
      activity,
      allocation: [...allocation.entries()]
        .map(([label, count]) => ({ key: label, label, count }))
        .sort((a, b) => (a.key === 'Unknown' ? 1 : b.key === 'Unknown' ? -1 : b.count - a.count)),
      signals: REPORT_SIGNAL_LABELS.filter((label) => signals.has(label)).map((label) => ({
        key: label,
        label: SIGNAL_LABELS[label],
        count: signals.get(label) ?? 0,
      })),
      categories,
      datasetVersion,
    };
  }

  private async kpis(userId: string, now: Date): Promise<DashboardKpisDto> {
    const today = utcDay(now);
    const weekStart = new Date(today.getTime() - 6 * DAY_MS);
    const prevStart = new Date(today.getTime() - 13 * DAY_MS);
    const [usage, savedHistory, devices, sharing, viewing, pending, approved, unread] =
      await Promise.all([
        this.prisma.lookupDailyCount.findMany({
          where: { userId, day: { gte: prevStart } },
          select: { day: true, lookups: true, scamChecks: true },
        }),
        this.prisma.lookupHistory.count({ where: { userId } }),
        this.prisma.registeredDevice.findMany({
          where: { ownerId: userId, revokedAt: null, enrollmentCredentialHash: { not: null } },
          select: { lastSeenAt: true },
        }),
        this.prisma.trackingSession.count({
          where: { ownerId: userId, status: 'ACTIVE', expiresAt: { gt: now } },
        }),
        this.prisma.sessionViewer.count({
          where: {
            viewerId: userId,
            revokedAt: null,
            acceptedAt: { not: null },
            session: { status: 'ACTIVE', expiresAt: { gt: now } },
          },
        }),
        this.prisma.fraudReport.count({ where: { reporterId: userId, status: 'PENDING' } }),
        this.prisma.fraudReport.count({ where: { reporterId: userId, status: 'APPROVED' } }),
        this.prisma.notification.count({
          where: {
            userId,
            readAt: null,
            createdAt: { gte: new Date(now.getTime() - 30 * DAY_MS) },
          },
        }),
      ]);
    let lookups7d = 0;
    let lookupsPrev7d = 0;
    for (const row of usage) {
      const total = row.lookups + row.scamChecks;
      if (row.day >= weekStart) lookups7d += total;
      else lookupsPrev7d += total;
    }
    const lastSeen = devices.reduce<Date | null>(
      (max, d) => (d.lastSeenAt && (!max || d.lastSeenAt > max) ? d.lastSeenAt : max),
      null,
    );
    return {
      lookups7d,
      lookupsPrev7d,
      savedHistory,
      enrolledDevices: devices.length,
      devicesLastSeenAt: lastSeen?.toISOString() ?? null,
      sharing,
      viewing,
      reportsPending: pending,
      reportsApproved: approved,
      unreadNotifications: unread,
    };
  }

  private async activity(userId: string): Promise<DashboardActivityDto[]> {
    const take = ACTIVITY_LIMIT;
    const [lookups, reports, shares, devices] = await Promise.all([
      this.prisma.lookupHistory.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take,
        select: {
          kind: true,
          maskedNumber: true,
          originalProvider: true,
          reportLabel: true,
          createdAt: true,
        },
      }),
      this.prisma.fraudReport.findMany({
        where: { reporterId: userId },
        orderBy: { createdAt: 'desc' },
        take,
        select: { reference: true, category: true, createdAt: true },
      }),
      this.prisma.trackingSession.findMany({
        where: { ownerId: userId },
        orderBy: { createdAt: 'desc' },
        take,
        select: { historyEnabled: true, createdAt: true, device: { select: { label: true } } },
      }),
      this.prisma.registeredDevice.findMany({
        where: { ownerId: userId, enrolledAt: { not: null } },
        orderBy: { enrolledAt: 'desc' },
        take,
        select: { label: true, platformLabel: true, enrolledAt: true },
      }),
    ]);
    const items: DashboardActivityDto[] = [
      ...lookups.map((l) => ({
        type: l.kind === 'SCAM_CHECK' ? ('SCAM_CHECK' as const) : ('LOOKUP' as const),
        subject: l.maskedNumber,
        detail:
          l.kind === 'SCAM_CHECK'
            ? signalLabel(l.reportLabel)
            : `Original allocation: ${l.originalProvider ?? 'Unknown'}`,
        at: l.createdAt.toISOString(),
      })),
      ...reports.map((r) => ({
        type: 'REPORT_SUBMITTED' as const,
        subject: r.reference,
        detail: CATEGORY_LABEL.get(r.category) ?? null,
        at: r.createdAt.toISOString(),
      })),
      ...shares.map((s) => ({
        type: 'SHARE_INVITED' as const,
        subject: s.device.label,
        detail: s.historyEnabled ? 'Live + history' : 'Live only',
        at: s.createdAt.toISOString(),
      })),
      ...devices.flatMap((d) =>
        d.enrolledAt
          ? [
              {
                type: 'DEVICE_ENROLLED' as const,
                subject: d.label,
                detail: d.platformLabel,
                at: d.enrolledAt.toISOString(),
              },
            ]
          : [],
      ),
    ];
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, ACTIVITY_LIMIT);
  }

  /** Counting reports by category, one per reporter; categories under the threshold are hidden. */
  private async categories(now: Date): Promise<DashboardDto['categories']> {
    const rows = await this.prisma.fraudReport.findMany({
      where: countingWhere(now),
      select: { id: true, reporterId: true, category: true, reviewedAt: true, numberKey: true },
    });
    // One report per reporter per number, matching how labels are counted.
    const byNumber = new Map<string, typeof rows>();
    for (const row of rows) {
      const list = byNumber.get(row.numberKey) ?? [];
      list.push(row);
      byNumber.set(row.numberKey, list);
    }
    const counts = new Map<string, number>();
    for (const list of byNumber.values()) {
      for (const row of distinctByReporter(list)) {
        counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
      }
    }
    const threshold = PROPOSED_AGGREGATE_SUPPRESSION_MIN;
    const items: DashboardCountDto[] = [];
    let suppressed = 0;
    for (const category of REPORT_CATEGORIES) {
      const count = counts.get(category.code) ?? 0;
      if (count === 0) continue;
      if (count < threshold) {
        suppressed += 1;
        continue;
      }
      items.push({ key: category.code, label: category.label, count });
    }
    items.sort((a, b) => b.count - a.count);
    return { threshold, items, suppressed };
  }
}
