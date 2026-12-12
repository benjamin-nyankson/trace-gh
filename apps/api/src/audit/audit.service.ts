import { Injectable, Logger } from '@nestjs/common';
import type { AuditEventDto, CursorPageMeta } from '@tracegh/types';
import type { AuditOutcome, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface AuditEntry {
  action: string;
  resourceType: string;
  outcome: AuditOutcome;
  requestId: string;
  actorId?: string | null;
  resourceId?: string | null;
}

/**
 * Append-style audit trail. Entries carry identifiers and outcomes only: never
 * coordinates, tokens, passwords, raw numbers or request bodies.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Records an entry; an audit write failure is logged but never breaks the request. */
  async record(entry: AuditEntry, tx: Prisma.TransactionClient = this.prisma): Promise<void> {
    try {
      await tx.auditLog.create({
        data: {
          action: entry.action,
          resourceType: entry.resourceType,
          outcome: entry.outcome,
          requestId: entry.requestId,
          actorId: entry.actorId ?? null,
          resourceId: entry.resourceId ?? null,
        },
      });
    } catch (error: unknown) {
      if (tx !== this.prisma) {
        throw error; // inside a transaction the caller decides
      }
      const name = error instanceof Error ? error.name : 'UNKNOWN';
      this.logger.warn(`Audit write failed for ${entry.action} (${name})`);
    }
  }

  async list(
    limit: number,
    cursor?: string,
  ): Promise<{ items: AuditEventDto[]; meta: CursorPageMeta }> {
    const rows = await this.prisma.auditLog.findMany({
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map((row) => ({
        id: row.id,
        actorId: row.actorId,
        action: row.action,
        resourceType: row.resourceType,
        resourceId: row.resourceId,
        outcome: row.outcome,
        requestId: row.requestId,
        createdAt: row.createdAt.toISOString(),
      })),
      meta: { nextCursor: rows.length > limit && last ? last.id : null, limit },
    };
  }
}
