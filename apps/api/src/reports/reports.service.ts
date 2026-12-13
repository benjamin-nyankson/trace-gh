import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type CategoryShare,
  ERROR_CODES,
  GHANA_REGIONS,
  type GhanaRegionCode,
  PROPOSED_AGGREGATE_SUPPRESSION_MIN,
  REPORT_LIMITS,
  type ReportCategory,
  SCAM_CHECK_DISCLAIMERS,
} from '@tracegh/constants';
import type {
  CursorPageMeta,
  FraudReportDto,
  RegionAggregatesDto,
  ReportTimelineEntryDto,
  ScamCheckCategoryDto,
  ScamCheckResultDto,
} from '@tracegh/types';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { AuditService } from '../audit/audit.service.js';
import { AppHttpException } from '../common/app-http.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import { LookupHistoryService } from '../numbers/lookup-history.service.js';
import {
  type CountingReport,
  countingCutoff,
  countingWhere,
  reportLabelFor,
  ReportSignalService,
} from '../numbers/report-signal.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateReportDto, UpdateReportDto } from './dto/reports.dto.js';
import { accraMonth, isUniqueViolation, newReference } from './reference.js';
import { cleanText, incidentDate, parseNumberOrThrow, requireNumberKey } from './report-input.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const REPORT_INCLUDE = {
  reviews: {
    select: { decision: true, reason: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.FraudReportInclude;

type ReportRow = Prisma.FraudReportGetPayload<{ include: typeof REPORT_INCLUDE }>;

function notFound(): AppHttpException {
  return new AppHttpException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, 'Report not found');
}

function conflict(message: string, details?: Record<string, unknown>): AppHttpException {
  return new AppHttpException(HttpStatus.CONFLICT, ERROR_CODES.CONFLICT, message, details);
}

export function rejectedTextCutoff(now = new Date()): Date {
  return new Date(now.getTime() - REPORT_LIMITS.rejectedTextDays * DAY_MS);
}

/** Most / some / few from a category's share of counting reports (3 or more reports). */
export function shareFor(count: number, total: number): CategoryShare {
  const ratio = count / total;
  if (ratio >= 0.5) {
    return 'MOST';
  }
  return ratio >= 0.25 ? 'SOME' : 'FEW';
}

export function categoriesFor(reports: CountingReport[]): ScamCheckCategoryDto[] {
  const counts = new Map<ReportCategory, number>();
  for (const report of reports) {
    const category = report.category as ReportCategory;
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const withShares = reports.length >= 3;
  return sorted.map(([category, count]) => ({
    category,
    share: withShares ? shareFor(count, reports.length) : null,
  }));
}

/**
 * Reports from the reporter's side, the scam check and regional totals. Reports never count
 * until a moderator approves them; reporters stay hidden from everyone else.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly signals: ReportSignalService,
    private readonly history: LookupHistoryService,
  ) {}

  // ------------------------------------------------------------ scam check and regions

  async check(userId: string, input: string, saveToHistory: boolean): Promise<ScamCheckResultDto> {
    const { number, masked } = parseNumberOrThrow(input);
    const key = this.signals.keyFor(number.e164);
    let result: Omit<ScamCheckResultDto, 'savedToHistory' | 'disclaimers'>;
    if (!key) {
      result = {
        maskedNumber: masked,
        nationalFormat: number.nationalFormat,
        label: 'UNAVAILABLE',
        mostRecentApprovedMonth: null,
        disputeUnderReview: false,
        categories: [],
      };
    } else {
      const [reports, openDisputes] = await Promise.all([
        this.signals.countingReports(key),
        this.signals.openDisputeCount(key),
      ]);
      const latest = reports.reduce<Date | null>(
        (max, r) => (r.reviewedAt && (!max || r.reviewedAt > max) ? r.reviewedAt : max),
        null,
      );
      result = {
        maskedNumber: masked,
        nationalFormat: number.nationalFormat,
        label: reportLabelFor(reports.length),
        mostRecentApprovedMonth: accraMonth(latest),
        disputeUnderReview: openDisputes > 0,
        categories: categoriesFor(reports),
      };
    }
    await this.history.countUsage(userId, 'SCAM_CHECK');
    if (saveToHistory) {
      await this.history.record(userId, {
        kind: 'SCAM_CHECK',
        maskedNumber: masked,
        originalProvider: null,
        reportLabel: result.label,
      });
    }
    return { ...result, savedToHistory: saveToHistory, disclaimers: [...SCAM_CHECK_DISCLAIMERS] };
  }

  /**
   * Counting reports per voluntarily given region, one per reporter. Regions with fewer
   * than the threshold of distinct reporters are suppressed. Never inferred from numbers.
   */
  async regions(now = new Date()): Promise<RegionAggregatesDto> {
    const rows = await this.prisma.fraudReport.findMany({
      where: { ...countingWhere(now), regionCode: { not: null } },
      select: { id: true, reporterId: true, regionCode: true },
    });
    const reporters = new Map<string, Set<string>>();
    for (const row of rows) {
      if (!row.regionCode) {
        continue;
      }
      const set = reporters.get(row.regionCode) ?? new Set<string>();
      set.add(row.reporterId ?? `report:${row.id}`);
      reporters.set(row.regionCode, set);
    }
    const threshold = PROPOSED_AGGREGATE_SUPPRESSION_MIN;
    return {
      threshold,
      windowMonths: REPORT_LIMITS.countingMonths,
      regions: GHANA_REGIONS.map((region) => {
        const count = reporters.get(region.code)?.size ?? 0;
        const suppressed = count < threshold;
        return {
          regionCode: region.code,
          name: region.name,
          reportCount: suppressed ? null : count,
          suppressed,
        };
      }),
    };
  }

  // ------------------------------------------------------------ reporter's own reports

  toDto(row: ReportRow, now = new Date()): FraudReportDto {
    const textExpired =
      row.status === 'REJECTED' &&
      row.reviewedAt !== null &&
      row.reviewedAt < rejectedTextCutoff(now);
    const timeline: ReportTimelineEntryDto[] = [
      { type: 'SUBMITTED', at: row.createdAt.toISOString(), decision: null, reason: null },
    ];
    if (row.correctedAt) {
      timeline.push({
        type: 'CORRECTED',
        at: row.correctedAt.toISOString(),
        decision: null,
        reason: null,
      });
    }
    for (const review of row.reviews) {
      timeline.push({
        type: 'REVIEWED',
        at: review.createdAt.toISOString(),
        decision: review.decision,
        // Reporters see the reason only when the report was not approved (approved screen 16).
        reason: review.decision === 'REJECT' ? review.reason : null,
      });
    }
    if (row.reReviewRequestedAt) {
      timeline.push({
        type: 'REREVIEW_REQUESTED',
        at: row.reReviewRequestedAt.toISOString(),
        decision: null,
        reason: null,
      });
    }
    if (row.setAsideAt) {
      timeline.push({
        type: 'SET_ASIDE',
        at: row.setAsideAt.toISOString(),
        decision: null,
        reason: null,
      });
    }
    if (row.withdrawnAt) {
      timeline.push({
        type: 'WITHDRAWN',
        at: row.withdrawnAt.toISOString(),
        decision: null,
        reason: null,
      });
    }
    timeline.sort((a, b) => a.at.localeCompare(b.at));
    const counting =
      row.status === 'APPROVED' &&
      row.setAsideAt === null &&
      row.reviewedAt !== null &&
      row.reviewedAt >= countingCutoff(now);
    return {
      id: row.id,
      reference: row.reference,
      maskedNumber: row.maskedNumber,
      category: row.category as ReportCategory,
      description: textExpired ? null : row.description,
      incidentAt: row.incidentAt?.toISOString() ?? null,
      regionCode: (row.regionCode as GhanaRegionCode | null) ?? null,
      status: row.status,
      counting,
      redactedNumberCount: row.redactedNumberCount,
      canCorrect: row.status === 'PENDING',
      canWithdraw: row.status !== 'WITHDRAWN',
      canRequestReview:
        row.status === 'REJECTED' &&
        row.reReviewRequestedAt === null &&
        row.description !== null &&
        !textExpired,
      createdAt: row.createdAt.toISOString(),
      timeline,
    };
  }

  private async findOwned(reporterId: string, id: string): Promise<ReportRow> {
    const row = await this.prisma.fraudReport.findFirst({
      where: { id, reporterId },
      include: REPORT_INCLUDE,
    });
    if (!row) {
      throw notFound();
    }
    return row;
  }

  private async requireVerified(userId: string, action: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { verifiedAt: true },
    });
    if (!user.verifiedAt) {
      throw new AppHttpException(
        HttpStatus.FORBIDDEN,
        ERROR_CODES.EMAIL_NOT_VERIFIED,
        `Verify your email address before ${action}`,
      );
    }
  }

  async create(
    auth: AuthContext,
    input: CreateReportDto,
    meta: RequestMeta,
  ): Promise<FraudReportDto> {
    await this.requireVerified(auth.userId, 'reporting a number');
    const { number, masked } = parseNumberOrThrow(input.number);
    const key = requireNumberKey(this.signals.keyFor(number.e164));
    const incidentAt = incidentDate(input.incidentAt);
    const description = cleanText(
      input.description,
      REPORT_LIMITS.descriptionMinLength,
      'description',
    );

    const pendingConflict = async (): Promise<AppHttpException | null> => {
      const existing = await this.prisma.fraudReport.findFirst({
        where: { reporterId: auth.userId, numberKey: key, status: 'PENDING' },
        select: { id: true, reference: true, createdAt: true },
      });
      return existing
        ? conflict('You already have a report about this number waiting for review', {
            reason: 'PENDING_REPORT_EXISTS',
            reportId: existing.id,
            reference: existing.reference,
            submittedAt: existing.createdAt.toISOString(),
          })
        : null;
    };
    const duplicate = await pendingConflict();
    if (duplicate) {
      throw duplicate;
    }
    const recent = await this.prisma.fraudReport.count({
      where: { reporterId: auth.userId, createdAt: { gte: new Date(Date.now() - DAY_MS) } },
    });
    if (recent >= REPORT_LIMITS.reportsPerDay) {
      throw new AppHttpException(
        HttpStatus.TOO_MANY_REQUESTS,
        ERROR_CODES.RATE_LIMITED,
        'You have sent the most reports allowed in a day. Try again tomorrow.',
      );
    }

    for (let attempt = 0; ; attempt += 1) {
      try {
        const created = await this.prisma.fraudReport.create({
          data: {
            reference: newReference('RPT'),
            reporterId: auth.userId,
            numberKey: key,
            maskedNumber: masked,
            category: input.category,
            description: description.text,
            redactedNumberCount: description.removed,
            regionCode: input.regionCode ?? null,
            incidentAt: incidentAt ?? null,
          },
          include: REPORT_INCLUDE,
        });
        await this.audit.record({
          action: 'REPORT_SUBMITTED',
          resourceType: 'FraudReport',
          resourceId: created.id,
          actorId: auth.userId,
          outcome: 'SUCCESS',
          requestId: meta.requestId,
        });
        return this.toDto(created);
      } catch (error: unknown) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
        const raced = await pendingConflict();
        if (raced) {
          throw raced;
        }
        if (attempt >= 2) {
          throw error; // repeated reference collisions: not expected
        }
      }
    }
  }

  async listMine(
    reporterId: string,
    limit: number,
    cursor?: string,
  ): Promise<{ items: FraudReportDto[]; meta: CursorPageMeta }> {
    if (cursor) {
      const owned = await this.prisma.fraudReport.count({ where: { id: cursor, reporterId } });
      if (owned === 0) {
        throw new AppHttpException(
          HttpStatus.BAD_REQUEST,
          ERROR_CODES.VALIDATION_FAILED,
          'Invalid cursor',
        );
      }
    }
    const rows = await this.prisma.fraudReport.findMany({
      where: { reporterId },
      include: REPORT_INCLUDE,
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    const now = new Date();
    return {
      items: page.map((row) => this.toDto(row, now)),
      meta: { nextCursor: rows.length > limit && last ? last.id : null, limit },
    };
  }

  async get(reporterId: string, id: string): Promise<FraudReportDto> {
    return this.toDto(await this.findOwned(reporterId, id));
  }

  /** Correct a report while it is still pending. The number can't change. */
  async update(
    auth: AuthContext,
    id: string,
    input: UpdateReportDto,
    meta: RequestMeta,
  ): Promise<FraudReportDto> {
    const row = await this.findOwned(auth.userId, id);
    if (row.status !== 'PENDING') {
      throw conflict('Only reports waiting for review can be corrected');
    }
    const description =
      input.description === undefined
        ? undefined
        : cleanText(input.description, REPORT_LIMITS.descriptionMinLength, 'description');
    const incidentAt = incidentDate(input.incidentAt);
    const data: Prisma.FraudReportUpdateManyMutationInput = { correctedAt: new Date() };
    if (input.category !== undefined) {
      data.category = input.category;
    }
    if (description) {
      data.description = description.text;
      data.redactedNumberCount = description.removed;
    }
    if (incidentAt !== undefined) {
      data.incidentAt = incidentAt;
    }
    if (input.regionCode !== undefined) {
      data.regionCode = input.regionCode;
    }
    const updated = await this.prisma.fraudReport.updateMany({
      where: { id, reporterId: auth.userId, status: 'PENDING' },
      data,
    });
    if (updated.count !== 1) {
      throw conflict('Only reports waiting for review can be corrected'); // reviewed meanwhile
    }
    await this.audit.record({
      action: 'REPORT_CORRECTED',
      resourceType: 'FraudReport',
      resourceId: id,
      actorId: auth.userId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    return this.get(auth.userId, id);
  }

  /** Withdraw at any stage before withdrawal; the text is deleted at once. */
  async withdraw(
    auth: AuthContext,
    id: string,
    confirmed: boolean,
    meta: RequestMeta,
  ): Promise<FraudReportDto> {
    if (!confirmed) {
      throw new AppHttpException(
        HttpStatus.BAD_REQUEST,
        ERROR_CODES.VALIDATION_FAILED,
        'Confirm that you want to withdraw this report',
      );
    }
    await this.findOwned(auth.userId, id);
    const updated = await this.prisma.fraudReport.updateMany({
      where: { id, reporterId: auth.userId, status: { not: 'WITHDRAWN' } },
      data: { status: 'WITHDRAWN', withdrawnAt: new Date(), description: null },
    });
    if (updated.count !== 1) {
      throw conflict('This report was already withdrawn');
    }
    await this.audit.record({
      action: 'REPORT_WITHDRAWN',
      resourceType: 'FraudReport',
      resourceId: id,
      actorId: auth.userId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    return this.get(auth.userId, id);
  }

  /** One request for another review of a not-approved report, within 30 days of the decision. */
  async requestReview(auth: AuthContext, id: string, meta: RequestMeta): Promise<FraudReportDto> {
    const row = await this.findOwned(auth.userId, id);
    if (!this.toDto(row).canRequestReview) {
      throw conflict(
        'Another review can only be requested once, for a report that was not approved',
      );
    }
    try {
      const updated = await this.prisma.fraudReport.updateMany({
        where: {
          id,
          reporterId: auth.userId,
          status: 'REJECTED',
          reReviewRequestedAt: null,
          description: { not: null },
          reviewedAt: { gte: rejectedTextCutoff() },
        },
        data: { status: 'PENDING', reReviewRequestedAt: new Date() },
      });
      if (updated.count !== 1) {
        throw conflict(
          'Another review can only be requested once, for a report that was not approved',
        );
      }
    } catch (error: unknown) {
      if (isUniqueViolation(error)) {
        throw conflict('You already have a report about this number waiting for review', {
          reason: 'PENDING_REPORT_EXISTS',
        });
      }
      throw error;
    }
    await this.audit.record({
      action: 'REPORT_REREVIEW_REQUESTED',
      resourceType: 'FraudReport',
      resourceId: id,
      actorId: auth.userId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    return this.get(auth.userId, id);
  }

  /** Deletes the text of not-approved reports 30 days after review. */
  async purgeRejectedText(now = new Date()): Promise<number> {
    const result = await this.prisma.fraudReport.updateMany({
      where: {
        status: 'REJECTED',
        reviewedAt: { lt: rejectedTextCutoff(now) },
        description: { not: null },
      },
      data: { description: null },
    });
    return result.count;
  }
}
