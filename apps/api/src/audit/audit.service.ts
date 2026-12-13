import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ERROR_CODES } from '@tracegh/constants';
import type { AuditEventDto, CursorPageMeta } from '@tracegh/types';
import { AppHttpException } from '../common/app-http.exception.js';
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
    filters: AuditFilters = {},
    cursor?: string,
  ): Promise<{ items: AuditEventDto[]; meta: CursorPageMeta }> {
    const where: Prisma.AuditLogWhereInput = {
      ...(filters.action ? { action: filters.action } : {}),
      ...(filters.outcome ? { outcome: filters.outcome } : {}),
      ...(filters.from || filters.to
        ? {
            createdAt: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lt: filters.to } : {}),
            },
          }
        : {}),
    };
    if (cursor) {
      // The cursor must belong to the same filtered list; otherwise start again (400).
      const inList = await this.prisma.auditLog.count({ where: { ...where, id: cursor } });
      if (inList === 0) {
        throw new AppHttpException(
          HttpStatus.BAD_REQUEST,
          ERROR_CODES.VALIDATION_FAILED,
          'Invalid cursor',
        );
      }
    }
    const rows = await this.prisma.auditLog.findMany({
      where,
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { actor: { select: { role: true } } },
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map((row) => ({
        id: row.id,
        actorRef: maskActorId(row.actorId),
        actorRole: row.actor?.role ?? null,
        action: row.action,
        resourceType: row.resourceType,
        // A User resource ID is an account ID: masked like the actor, never shown in full.
        resourceId: row.resourceType === 'User' ? maskActorId(row.resourceId) : row.resourceId,
        outcome: row.outcome,
        requestId: row.requestId,
        createdAt: row.createdAt.toISOString(),
      })),
      meta: { nextCursor: rows.length > limit && last ? last.id : null, limit },
    };
  }

  /** Distinct action codes, for the filter list. */
  async actions(): Promise<string[]> {
    const rows = await this.prisma.auditLog.findMany({
      distinct: ['action'],
      select: { action: true },
      orderBy: { action: 'asc' },
    });
    return rows.map((row) => row.action);
  }
}

export interface AuditFilters {
  action?: string | undefined;
  outcome?: AuditOutcome | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
}

/** Short reference for an actor (`usr_…3f9a`): enough to follow one account, not its full ID. */
export function maskActorId(id: string | null): string | null {
  return id ? `usr_…${id.replaceAll('-', '').slice(-4)}` : null;
}
