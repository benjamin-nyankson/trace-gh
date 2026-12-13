import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  PROPOSED_RETENTION_DEFAULTS,
  type ReportSignalLabel,
} from '@tracegh/constants';
import type { CursorPageMeta, LookupHistoryItemDto } from '@tracegh/types';
import { AppHttpException } from '../common/app-http.exception.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Daily usage counts are kept 35 days: enough for the 30-day admin period plus a margin. */
export const USAGE_RETENTION_DAYS = 35;

/** Midnight UTC of the given instant (the Accra calendar day). */
export function utcDay(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
}

export interface LookupHistoryEntry {
  kind: 'LOOKUP' | 'SCAM_CHECK';
  /** Masked only; raw numbers are never stored. */
  maskedNumber: string;
  originalProvider: string | null;
  reportLabel: ReportSignalLabel | null;
}

/**
 * Opt-in lookup history: masked numbers only, owner-scoped, and kept for the proposed
 * retention window (7 days). Expired rows are purged whenever history is written or read.
 */
@Injectable()
export class LookupHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  private cutoff(now = new Date()): Date {
    return new Date(now.getTime() - PROPOSED_RETENTION_DEFAULTS.lookupHistoryDays * DAY_MS);
  }

  /** Deletes history older than the retention window for every user. */
  async purgeExpired(now = new Date()): Promise<number> {
    const result = await this.prisma.lookupHistory.deleteMany({
      where: { createdAt: { lt: this.cutoff(now) } },
    });
    return result.count;
  }

  /**
   * Counts one completed lookup or scam check for the day (Africa/Accra is UTC+0). Counts only:
   * which number was checked is never stored here. Kept for USAGE_RETENTION_DAYS.
   */
  async countUsage(
    userId: string,
    kind: LookupHistoryEntry['kind'],
    now = new Date(),
  ): Promise<void> {
    const day = utcDay(now);
    const field = kind === 'LOOKUP' ? 'lookups' : 'scamChecks';
    await this.prisma.lookupDailyCount.upsert({
      where: { userId_day: { userId, day } },
      create: { userId, day, [field]: 1 },
      update: { [field]: { increment: 1 } },
    });
  }

  async purgeUsage(now = new Date()): Promise<number> {
    const cutoff = new Date(utcDay(now).getTime() - USAGE_RETENTION_DAYS * DAY_MS);
    const result = await this.prisma.lookupDailyCount.deleteMany({
      where: { day: { lt: cutoff } },
    });
    return result.count;
  }

  async record(userId: string, entry: LookupHistoryEntry): Promise<void> {
    await this.purgeExpired();
    await this.prisma.lookupHistory.create({ data: { userId, ...entry } });
  }

  async list(
    userId: string,
    limit: number,
    cursor?: string,
  ): Promise<{ items: LookupHistoryItemDto[]; meta: CursorPageMeta }> {
    await this.purgeExpired();
    if (cursor) {
      // A cursor must be one of the caller's own entries; never position on another user's row.
      const owned = await this.prisma.lookupHistory.count({ where: { id: cursor, userId } });
      if (owned === 0) {
        throw new AppHttpException(
          HttpStatus.BAD_REQUEST,
          ERROR_CODES.VALIDATION_FAILED,
          'Invalid cursor',
        );
      }
    }
    const rows = await this.prisma.lookupHistory.findMany({
      where: { userId, createdAt: { gte: this.cutoff() } },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map((row) => ({
        id: row.id,
        kind: row.kind === 'SCAM_CHECK' ? 'SCAM_CHECK' : 'LOOKUP',
        maskedNumber: row.maskedNumber,
        originalProvider: row.originalProvider,
        reportLabel: (row.reportLabel as ReportSignalLabel | null) ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
      meta: { nextCursor: rows.length > limit && last ? last.id : null, limit },
    };
  }

  async clear(userId: string): Promise<number> {
    const result = await this.prisma.lookupHistory.deleteMany({ where: { userId } });
    return result.count;
  }
}
