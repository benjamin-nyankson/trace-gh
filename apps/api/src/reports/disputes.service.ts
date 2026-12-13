import { HttpStatus, Injectable } from '@nestjs/common';
import { ERROR_CODES, REPORT_LIMITS } from '@tracegh/constants';
import type { DisputeDto } from '@tracegh/types';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { AuditService } from '../audit/audit.service.js';
import { AppHttpException } from '../common/app-http.exception.js';
import { countingWhere, ReportSignalService } from '../numbers/report-signal.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateDisputeDto } from './dto/reports.dto.js';
import { isUniqueViolation, newReference } from './reference.js';
import { cleanText, parseNumberOrThrow, requireNumberKey } from './report-input.js';

const DAY_MS = 24 * 60 * 60 * 1000;

interface DisputeRow {
  id: string;
  reference: string;
  maskedNumber: string;
  status: DisputeDto['status'];
  reason: string;
  decisionReason: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
  _count: { items: number };
}

function conflict(message: string, reason: string): AppHttpException {
  return new AppHttpException(HttpStatus.CONFLICT, ERROR_CODES.CONFLICT, message, { reason });
}

/**
 * Disputes from someone who says a reported number is theirs. A dispute covers the
 * reports counting when it is raised; ownership of the number can't be verified, so a
 * moderator decides. The requester is never shown to moderators or reporters.
 */
@Injectable()
export class DisputesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly signals: ReportSignalService,
  ) {}

  private toDto(row: DisputeRow): DisputeDto {
    return {
      id: row.id,
      reference: row.reference,
      maskedNumber: row.maskedNumber,
      status: row.status,
      statement: row.reason,
      reportCount: row._count.items,
      decisionReason: row.decisionReason,
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
    };
  }

  private readonly select = {
    id: true,
    reference: true,
    maskedNumber: true,
    status: true,
    reason: true,
    decisionReason: true,
    createdAt: true,
    resolvedAt: true,
    _count: { select: { items: true } },
  } as const;

  async create(auth: AuthContext, input: CreateDisputeDto, meta: RequestMeta): Promise<DisputeDto> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: auth.userId },
      select: { verifiedAt: true },
    });
    if (!user.verifiedAt) {
      throw new AppHttpException(
        HttpStatus.FORBIDDEN,
        ERROR_CODES.EMAIL_NOT_VERIFIED,
        'Verify your email address before raising a dispute',
      );
    }
    const { number, masked } = parseNumberOrThrow(input.number);
    const key = requireNumberKey(this.signals.keyFor(number.e164));
    const statement = cleanText(
      input.statement,
      REPORT_LIMITS.disputeStatementMinLength,
      'statement',
    );

    const open = await this.prisma.reportDispute.count({
      where: { requesterId: auth.userId, numberKey: key, status: 'OPEN' },
    });
    if (open > 0) {
      throw conflict('You already have an open dispute about this number', 'DISPUTE_OPEN');
    }
    const recent = await this.prisma.reportDispute.count({
      where: { requesterId: auth.userId, createdAt: { gte: new Date(Date.now() - DAY_MS) } },
    });
    if (recent >= REPORT_LIMITS.disputesPerDay) {
      throw new AppHttpException(
        HttpStatus.TOO_MANY_REQUESTS,
        ERROR_CODES.RATE_LIMITED,
        'You have raised the most disputes allowed in a day. Try again tomorrow.',
      );
    }
    const covered = await this.prisma.fraudReport.findMany({
      where: { numberKey: key, ...countingWhere() },
      select: { id: true },
    });
    if (covered.length === 0) {
      throw conflict(
        'There are no counting reports about this number to dispute',
        'NOTHING_TO_DISPUTE',
      );
    }

    for (let attempt = 0; ; attempt += 1) {
      try {
        const created = await this.prisma.reportDispute.create({
          data: {
            reference: newReference('DSP'),
            requesterId: auth.userId,
            numberKey: key,
            maskedNumber: masked,
            reason: statement.text,
            items: { create: covered.map((r) => ({ reportId: r.id })) },
          },
          select: { id: true },
        });
        await this.audit.record({
          action: 'DISPUTE_OPENED',
          resourceType: 'ReportDispute',
          resourceId: created.id,
          actorId: auth.userId,
          outcome: 'SUCCESS',
          requestId: meta.requestId,
        });
        const row = await this.prisma.reportDispute.findUniqueOrThrow({
          where: { id: created.id },
          select: this.select,
        });
        return this.toDto(row);
      } catch (error: unknown) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
        const raced = await this.prisma.reportDispute.count({
          where: { requesterId: auth.userId, numberKey: key, status: 'OPEN' },
        });
        if (raced > 0) {
          throw conflict('You already have an open dispute about this number', 'DISPUTE_OPEN');
        }
        if (attempt >= 2) {
          throw error;
        }
      }
    }
  }

  async listMine(requesterId: string): Promise<DisputeDto[]> {
    const rows = await this.prisma.reportDispute.findMany({
      where: { requesterId },
      select: this.select,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
    return rows.map((row) => this.toDto(row));
  }
}
