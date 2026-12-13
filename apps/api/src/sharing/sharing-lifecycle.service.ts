import { Inject, Injectable } from '@nestjs/common';
import { SHARING_POLICY_VERSION } from '@tracegh/constants';
import { AuditService } from '../audit/audit.service.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import type {
  Prisma,
  SessionEndReason,
  TrackingSessionStatus,
} from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SharingEvents } from './sharing-events.js';

const HOUR_MS = 60 * 60 * 1000;
const OPEN_STATUSES: TrackingSessionStatus[] = ['PENDING', 'ACTIVE'];

/** Reasons that end a session by time rather than by someone's choice. */
const TIME_REASONS: SessionEndReason[] = ['EXPIRED', 'INVITATION_EXPIRED'];

export interface EndContext {
  actorId: string | null;
  requestId: string;
}

interface EndingSession {
  id: string;
  ownerId: string;
  owner: { displayName: string };
  device: { label: string };
  viewers: { viewerId: string; acceptedAt: Date | null; viewer: { displayName: string } }[];
}

interface OpenSessionRow {
  id: string;
  ownerId: string;
  status: TrackingSessionStatus;
  expiresAt: Date;
  inviteExpiresAt: Date;
  grantedAt: Date | null;
  historyEnabled: boolean;
}

/**
 * Ends sessions (stop, decline, leave, revoke, expiry) consistently: status and reason are
 * written atomically, the viewer's access is revoked, coordinates that were only kept for
 * the live view are deleted, and the session's own room is told it ended.
 */
@Injectable()
export class SharingLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly events: SharingEvents,
    private readonly notifications: NotificationsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Why an open session should end now by time, or null if it is still current. */
  dueReason(
    session: Pick<OpenSessionRow, 'status' | 'expiresAt' | 'inviteExpiresAt'>,
    now = new Date(),
  ): SessionEndReason | null {
    if (!OPEN_STATUSES.includes(session.status)) {
      return null;
    }
    if (session.expiresAt <= now) {
      return 'EXPIRED';
    }
    if (session.status === 'PENDING' && session.inviteExpiresAt <= now) {
      return 'INVITATION_EXPIRED';
    }
    return null;
  }

  /** Expiry check on access: ends the session if its time is up. Returns true if it ended. */
  async expireIfDue(session: OpenSessionRow, requestId: string): Promise<boolean> {
    const reason = this.dueReason(session);
    if (!reason) {
      return false;
    }
    await this.end(session.id, reason, { actorId: null, requestId });
    return true;
  }

  /**
   * Ends one open session. Idempotent: returns false when it had already ended (another
   * request won the race), in which case nothing is emitted twice.
   */
  async end(sessionId: string, reason: SessionEndReason, ctx: EndContext): Promise<boolean> {
    const now = new Date();
    const ended = await this.prisma.$transaction(async (tx) => {
      const session = await tx.trackingSession.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          status: true,
          grantedAt: true,
          historyEnabled: true,
          ownerId: true,
          owner: { select: { displayName: true } },
          device: { select: { label: true } },
          viewers: {
            where: { revokedAt: null },
            select: { viewerId: true, acceptedAt: true, viewer: { select: { displayName: true } } },
          },
        },
      });
      if (!session || !OPEN_STATUSES.includes(session.status)) {
        return false;
      }
      const claimed = await tx.trackingSession.updateMany({
        where: { id: sessionId, status: { in: OPEN_STATUSES } },
        data: {
          status: TIME_REASONS.includes(reason) ? 'EXPIRED' : 'REVOKED',
          endedAt: now,
          endReason: reason,
        },
      });
      if (claimed.count !== 1) {
        return false;
      }
      await tx.sessionViewer.updateMany({
        where: { sessionId, revokedAt: null },
        data: { revokedAt: now },
      });
      if (!session.historyEnabled) {
        // Without history consent only the live point existed; it goes with the session.
        await tx.locationPoint.deleteMany({ where: { sessionId } });
      }
      if (ctx.actorId && !TIME_REASONS.includes(reason)) {
        await tx.consentRecord.create({
          data: {
            sessionId,
            actorId: ctx.actorId,
            action: 'REVOKE',
            policyVersion: SHARING_POLICY_VERSION,
            scope: `end:${reason.toLowerCase()}`,
          },
        });
      }
      await this.audit.record(
        {
          action: TIME_REASONS.includes(reason)
            ? 'SHARING_SESSION_EXPIRED'
            : 'SHARING_SESSION_ENDED',
          resourceType: 'TrackingSession',
          resourceId: sessionId,
          actorId: ctx.actorId,
          outcome: 'SUCCESS',
          requestId: ctx.requestId,
        },
        tx,
      );
      await this.notifyEnded(session, reason, ctx.actorId, tx);
      return true;
    });
    if (ended) {
      await this.events.ended({ sessionId, reason });
    }
    return ended;
  }

  /**
   * Tells the other people in a session that it ended; never the person who ended it. The
   * owner learns the viewer's name only if the viewer had accepted; a decline names no one.
   */
  private async notifyEnded(
    session: EndingSession,
    reason: SessionEndReason,
    actorId: string | null,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const viewer = session.viewers.find((v) => v.acceptedAt !== null);
    if (reason === 'DECLINED') {
      if (actorId !== session.ownerId) {
        await this.notifications.notify(
          session.ownerId,
          { type: 'SHARE_DECLINED', sessionId: session.id },
          tx,
        );
      }
      return;
    }
    const ownerReasons: SessionEndReason[] = ['VIEWER_LEFT', 'EXPIRED', 'INVITATION_EXPIRED'];
    if (ownerReasons.includes(reason) && actorId !== session.ownerId) {
      await this.notifications.notify(
        session.ownerId,
        {
          type: 'SHARE_ENDED',
          sessionId: session.id,
          reason,
          otherName: viewer?.viewer.displayName ?? null,
          deviceLabel: session.device.label,
          role: 'OWNER',
        },
        tx,
      );
    }
    const viewerReasons: SessionEndReason[] = ['OWNER_STOPPED', 'EXPIRED', 'DEVICE_REVOKED'];
    if (viewer && viewerReasons.includes(reason) && actorId !== viewer.viewerId) {
      await this.notifications.notify(
        viewer.viewerId,
        {
          type: 'SHARE_ENDED',
          sessionId: session.id,
          reason,
          otherName: session.owner.displayName,
          deviceLabel: null,
          role: 'VIEWER',
        },
        tx,
      );
    }
  }

  /** Ends every open session matching `where` (e.g. all sessions of a revoked device). */
  async endMany(
    where: Prisma.TrackingSessionWhereInput,
    reason: SessionEndReason,
    ctx: EndContext,
  ): Promise<number> {
    const open = await this.prisma.trackingSession.findMany({
      where: { ...where, status: { in: OPEN_STATUSES } },
      select: { id: true },
    });
    let count = 0;
    for (const { id } of open) {
      if (await this.end(id, reason, ctx)) {
        count += 1;
      }
    }
    return count;
  }

  /** Scheduled sweep: ends every session whose time is up. */
  async expireDue(requestId: string, now = new Date()): Promise<number> {
    const due = await this.prisma.trackingSession.findMany({
      where: {
        status: { in: OPEN_STATUSES },
        OR: [{ expiresAt: { lte: now } }, { status: 'PENDING', inviteExpiresAt: { lte: now } }],
      },
      select: { id: true, status: true, expiresAt: true, inviteExpiresAt: true },
    });
    let count = 0;
    for (const session of due) {
      const reason = this.dueReason(session, now);
      if (reason && (await this.end(session.id, reason, { actorId: null, requestId }))) {
        count += 1;
      }
    }
    return count;
  }

  /** Deletes opt-in history older than the retention window, and any orphaned live points. */
  async purgeLocations(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - this.config.RETENTION_HOURS * HOUR_MS);
    const old = await this.prisma.locationPoint.deleteMany({
      where: { capturedAt: { lt: cutoff } },
    });
    const orphaned = await this.prisma.locationPoint.deleteMany({
      where: { session: { historyEnabled: false, status: { notIn: OPEN_STATUSES } } },
    });
    return old.count + orphaned.count;
  }

  retentionCutoff(now = new Date()): Date {
    return new Date(now.getTime() - this.config.RETENTION_HOURS * HOUR_MS);
  }
}
