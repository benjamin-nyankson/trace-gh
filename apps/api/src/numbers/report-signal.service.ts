import { Inject, Injectable } from '@nestjs/common';
import {
  PROPOSED_MULTIPLE_REPORTS_THRESHOLD,
  REPORT_LIMITS,
  type ReportSignalLabel,
} from '@tracegh/constants';
import type { ReportSummaryDto } from '@tracegh/types';
import { hmacSha256 } from '../common/crypto.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Server-side key for an E.164 number (NUMBER_HMAC_KEY, separate from JWT secrets). */
export function numberKey(hmacKey: string, e164: string): string {
  return hmacSha256(hmacKey, e164);
}

/** Label for a number of distinct counting reporters. */
export function reportLabelFor(distinctReporters: number): ReportSignalLabel {
  if (distinctReporters <= 0) {
    return 'NO_REPORTS';
  }
  return distinctReporters >= PROPOSED_MULTIPLE_REPORTS_THRESHOLD
    ? 'MULTIPLE_MODERATED_REPORTS'
    : 'LIMITED_REPORTS';
}

/** Start of the 12-month counting window (approved screen 14). */
export function countingCutoff(now = new Date()): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - REPORT_LIMITS.countingMonths);
  return cutoff;
}

/**
 * Reports that count toward a number's signal: approved by a moderator within the last
 * 12 months and not set aside by an upheld dispute. Pending, rejected and withdrawn
 * reports never count.
 */
export function countingWhere(now = new Date()): Prisma.FraudReportWhereInput {
  return { status: 'APPROVED', setAsideAt: null, reviewedAt: { gte: countingCutoff(now) } };
}

export interface CountingReport {
  id: string;
  reporterId: string | null;
  category: string;
  reviewedAt: Date | null;
}

/**
 * One report per reporter (the most recently approved), so a single account can't move a
 * number's label. Reports whose reporter deleted their account count individually.
 */
export function distinctByReporter<T extends CountingReport>(reports: T[]): T[] {
  const latest = new Map<string, T>();
  for (const report of reports) {
    const key = report.reporterId ?? `report:${report.id}`;
    const current = latest.get(key);
    if (!current || (report.reviewedAt?.getTime() ?? 0) > (current.reviewedAt?.getTime() ?? 0)) {
      latest.set(key, report);
    }
  }
  return [...latest.values()];
}

/**
 * Community signal from counting reports only. No reporter identity, report text or exact
 * count is returned.
 */
@Injectable()
export class ReportSignalService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** The number key, or null when NUMBER_HMAC_KEY is not configured. */
  keyFor(e164: string): string | null {
    const key = this.config.NUMBER_HMAC_KEY;
    return key ? numberKey(key, e164) : null;
  }

  /** Counting reports for one number, one per reporter. */
  async countingReports(key: string, now = new Date()): Promise<CountingReport[]> {
    const rows = await this.prisma.fraudReport.findMany({
      where: { numberKey: key, ...countingWhere(now) },
      select: { id: true, reporterId: true, category: true, reviewedAt: true },
    });
    return distinctByReporter(rows);
  }

  async openDisputeCount(key: string): Promise<number> {
    return this.prisma.reportDispute.count({ where: { numberKey: key, status: 'OPEN' } });
  }

  async summarizeKey(key: string): Promise<ReportSummaryDto> {
    const [reports, openDisputes] = await Promise.all([
      this.countingReports(key),
      this.openDisputeCount(key),
    ]);
    return { label: reportLabelFor(reports.length), disputeUnderReview: openDisputes > 0 };
  }

  async summarize(e164: string): Promise<ReportSummaryDto> {
    const key = this.keyFor(e164);
    if (!key) {
      return { label: 'UNAVAILABLE', disputeUnderReview: null };
    }
    return this.summarizeKey(key);
  }
}
