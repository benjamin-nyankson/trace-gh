import { HttpStatus, Injectable } from '@nestjs/common';
import { ERROR_CODES, type GhanaRegionCode, type ReportCategory } from '@tracegh/constants';
import type {
  CursorPageMeta,
  ModerationDisputeDto,
  ModerationDisputeItemDto,
  ModerationQueueItemDto,
  ModerationReportDto,
  ModerationSummaryDto,
} from '@tracegh/types';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { AuditService } from '../audit/audit.service.js';
import { AppHttpException } from '../common/app-http.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ReportSignalService } from '../numbers/report-signal.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ModerationQueueQueryDto } from './dto/moderation.dto.js';
import { accraMonth } from './reference.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function notFound(what: string): AppHttpException {
  return new AppHttpException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, `${what} not found`);
}

function alreadyDecided(what: string): AppHttpException {
  return new AppHttpException(
    HttpStatus.CONFLICT,
    ERROR_CODES.CONFLICT,
    `This ${what} was already decided`,
  );
}

/**
 * Reports a moderator may review: pending, not their own, and not one they reviewed before
 * (a re-review goes to someone else). Reports of deleted accounts are reviewable by anyone.
 */
function reviewableReports(moderatorId: string): Prisma.FraudReportWhereInput {
  return {
    status: 'PENDING',
    OR: [{ reporterId: null }, { reporterId: { not: moderatorId } }],
    reviews: { none: { moderatorId } },
  };
}

/** Disputes a moderator may decide: open, not raised by them, and not about their own reports. */
function reviewableDisputes(moderatorId: string): Prisma.ReportDisputeWhereInput {
  return {
    status: 'OPEN',
    OR: [{ requesterId: null }, { requesterId: { not: moderatorId } }],
    items: { none: { report: { reporterId: moderatorId } } },
  };
}

/**
 * Moderation for MODERATOR and ADMIN roles. Moderators never see who reported or who
 * disputed, numbers stay masked, every decision needs a reason and is audited, and the
 * person affected is notified without the moderator's identity.
 */
@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly signals: ReportSignalService,
    private readonly notifications: NotificationsService,
  ) {}

  async summary(moderatorId: string, now = new Date()): Promise<ModerationSummaryDto> {
    const where = reviewableReports(moderatorId);
    const [pendingReports, waitingOverThreeDays, openDisputes] = await Promise.all([
      this.prisma.fraudReport.count({ where }),
      this.prisma.fraudReport.count({
        where: { ...where, createdAt: { lt: new Date(now.getTime() - 3 * DAY_MS) } },
      }),
      this.prisma.reportDispute.count({ where: reviewableDisputes(moderatorId) }),
    ]);
    return { pendingReports, waitingOverThreeDays, openDisputes };
  }

  async queue(
    moderatorId: string,
    query: ModerationQueueQueryDto,
    limit: number,
  ): Promise<{ items: ModerationQueueItemDto[]; meta: CursorPageMeta }> {
    const where: Prisma.FraudReportWhereInput = {
      ...reviewableReports(moderatorId),
      ...(query.category ? { category: query.category } : {}),
    };
    if (query.cursor) {
      const visible = await this.prisma.fraudReport.count({
        where: { ...where, id: query.cursor },
      });
      if (visible === 0) {
        throw new AppHttpException(
          HttpStatus.BAD_REQUEST,
          ERROR_CODES.VALIDATION_FAILED,
          'Invalid cursor',
        );
      }
    }
    const direction = query.sort === 'newest' ? 'desc' : 'asc';
    const rows = await this.prisma.fraudReport.findMany({
      where,
      select: {
        id: true,
        reference: true,
        maskedNumber: true,
        category: true,
        createdAt: true,
        reReviewRequestedAt: true,
      },
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: direction }, { id: direction }],
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map((row) => ({
        id: row.id,
        reference: row.reference,
        maskedNumber: row.maskedNumber,
        category: row.category as ReportCategory,
        submittedAt: row.createdAt.toISOString(),
        reReview: row.reReviewRequestedAt !== null,
      })),
      meta: { nextCursor: rows.length > limit && last ? last.id : null, limit },
    };
  }

  async report(moderatorId: string, id: string): Promise<ModerationReportDto> {
    const row = await this.prisma.fraudReport.findFirst({
      where: { ...reviewableReports(moderatorId), id },
      select: {
        id: true,
        reference: true,
        numberKey: true,
        maskedNumber: true,
        category: true,
        description: true,
        incidentAt: true,
        regionCode: true,
        redactedNumberCount: true,
        createdAt: true,
        reReviewRequestedAt: true,
        reviews: {
          select: { decision: true, reason: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!row?.description) {
      throw notFound('Report');
    }
    const [summary, pendingReports] = await Promise.all([
      this.signals.summarizeKey(row.numberKey),
      this.prisma.fraudReport.count({ where: { numberKey: row.numberKey, status: 'PENDING' } }),
    ]);
    const openDisputes = await this.signals.openDisputeCount(row.numberKey);
    const previous = row.reReviewRequestedAt ? row.reviews[0] : undefined;
    return {
      id: row.id,
      reference: row.reference,
      maskedNumber: row.maskedNumber,
      category: row.category as ReportCategory,
      submittedAt: row.createdAt.toISOString(),
      reReview: row.reReviewRequestedAt !== null,
      description: row.description,
      incidentAt: row.incidentAt?.toISOString() ?? null,
      regionCode: (row.regionCode as GhanaRegionCode | null) ?? null,
      redactedNumberCount: row.redactedNumberCount,
      previousReview: previous
        ? {
            decision: previous.decision,
            reason: previous.reason,
            at: previous.createdAt.toISOString(),
          }
        : null,
      numberContext: { label: summary.label, pendingReports, openDisputes },
    };
  }

  async reviewReport(
    auth: AuthContext,
    id: string,
    decision: 'APPROVE' | 'REJECT',
    reason: string,
    meta: RequestMeta,
  ): Promise<{ id: string; status: string }> {
    const trimmed = reason.trim();
    const visible = await this.prisma.fraudReport.findFirst({
      where: {
        id,
        OR: [{ reporterId: null }, { reporterId: { not: auth.userId } }],
        reviews: { none: { moderatorId: auth.userId } },
      },
      select: { status: true },
    });
    if (!visible) {
      throw notFound('Report');
    }
    const status = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    const result = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.fraudReport.updateMany({
        where: { ...reviewableReports(auth.userId), id },
        data: { status, reviewedAt: now },
      });
      if (claimed.count !== 1) {
        return null;
      }
      await tx.reportReview.create({
        data: { reportId: id, moderatorId: auth.userId, decision, reason: trimmed },
      });
      const report = await tx.fraudReport.findUniqueOrThrow({
        where: { id },
        select: { reporterId: true, reference: true },
      });
      await this.audit.record(
        {
          action: decision === 'APPROVE' ? 'REPORT_APPROVED' : 'REPORT_REJECTED',
          resourceType: 'FraudReport',
          resourceId: id,
          actorId: auth.userId,
          outcome: 'SUCCESS',
          requestId: meta.requestId,
        },
        tx,
      );
      if (report.reporterId) {
        await this.notifications.notify(
          report.reporterId,
          { type: 'REPORT_REVIEWED', reportId: id, reference: report.reference, decision },
          tx,
        );
      }
      return { id, status };
    });
    if (!result) {
      throw alreadyDecided('report');
    }
    return result;
  }

  async disputes(moderatorId: string): Promise<ModerationDisputeItemDto[]> {
    const rows = await this.prisma.reportDispute.findMany({
      where: reviewableDisputes(moderatorId),
      select: {
        id: true,
        reference: true,
        maskedNumber: true,
        createdAt: true,
        items: { select: { report: { select: { category: true } } } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 100,
    });
    return rows.map((row) => ({
      id: row.id,
      reference: row.reference,
      maskedNumber: row.maskedNumber,
      openedAt: row.createdAt.toISOString(),
      reportCount: row.items.length,
      categories: [...new Set(row.items.map((i) => i.report.category as ReportCategory))],
    }));
  }

  async dispute(moderatorId: string, id: string): Promise<ModerationDisputeDto> {
    const row = await this.prisma.reportDispute.findFirst({
      where: { ...reviewableDisputes(moderatorId), id },
      select: {
        id: true,
        reference: true,
        maskedNumber: true,
        reason: true,
        createdAt: true,
        items: {
          select: { report: { select: { reference: true, category: true, reviewedAt: true } } },
        },
      },
    });
    if (!row) {
      throw notFound('Dispute');
    }
    const reports = row.items
      .map((i) => ({
        reference: i.report.reference,
        category: i.report.category as ReportCategory,
        approvedMonth: accraMonth(i.report.reviewedAt),
      }))
      .sort((a, b) => (a.approvedMonth ?? '').localeCompare(b.approvedMonth ?? ''));
    return {
      id: row.id,
      reference: row.reference,
      maskedNumber: row.maskedNumber,
      openedAt: row.createdAt.toISOString(),
      reportCount: reports.length,
      categories: [...new Set(reports.map((r) => r.category))],
      statement: row.reason,
      reports,
    };
  }

  async reviewDispute(
    auth: AuthContext,
    id: string,
    decision: 'UPHOLD' | 'DISMISS',
    reason: string,
    meta: RequestMeta,
  ): Promise<{ id: string; status: string }> {
    const trimmed = reason.trim();
    const visible = await this.prisma.reportDispute.findFirst({
      where: {
        id,
        OR: [{ requesterId: null }, { requesterId: { not: auth.userId } }],
        items: { none: { report: { reporterId: auth.userId } } },
      },
      select: { id: true },
    });
    if (!visible) {
      throw notFound('Dispute');
    }
    const status = decision === 'UPHOLD' ? 'UPHELD' : 'DISMISSED';
    const result = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.reportDispute.updateMany({
        where: { ...reviewableDisputes(auth.userId), id },
        data: { status, resolvedAt: now, moderatorId: auth.userId, decisionReason: trimmed },
      });
      if (claimed.count !== 1) {
        return null;
      }
      if (decision === 'UPHOLD') {
        // Stops counting only the reports this dispute lists; they are kept, not deleted.
        await tx.fraudReport.updateMany({
          where: {
            disputeItems: { some: { disputeId: id } },
            status: 'APPROVED',
            setAsideAt: null,
          },
          data: { setAsideAt: now },
        });
      }
      const dispute = await tx.reportDispute.findUniqueOrThrow({
        where: { id },
        select: { requesterId: true, reference: true },
      });
      await this.audit.record(
        {
          action: decision === 'UPHOLD' ? 'DISPUTE_UPHELD' : 'DISPUTE_DISMISSED',
          resourceType: 'ReportDispute',
          resourceId: id,
          actorId: auth.userId,
          outcome: 'SUCCESS',
          requestId: meta.requestId,
        },
        tx,
      );
      if (dispute.requesterId) {
        await this.notifications.notify(
          dispute.requesterId,
          { type: 'DISPUTE_REVIEWED', disputeId: id, reference: dispute.reference, decision },
          tx,
        );
      }
      return { id, status };
    });
    if (!result) {
      throw alreadyDecided('dispute');
    }
    return result;
  }
}
