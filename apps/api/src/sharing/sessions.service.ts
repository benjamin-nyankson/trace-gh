import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  type ErrorCode,
  PAGINATION,
  PROPOSED_SHARING_DEFAULTS,
  SHARING_DURATION_MINUTES,
  SHARING_POLICY_VERSION,
} from '@tracegh/constants';
import type {
  TrailSummaryDto,
  CursorPageMeta,
  LocationPointDto,
  SessionLocationDto,
  SharingSessionDto,
} from '@tracegh/types';
import { isLocationStale, maskEmail, normalizeEmail } from '@tracegh/validators';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { AuditService } from '../audit/audit.service.js';
import { AppHttpException } from '../common/app-http.exception.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import type { Prisma } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SharingEvents } from './sharing-events.js';
import { SharingLifecycleService } from './sharing-lifecycle.service.js';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const SESSION_INCLUDE = {
  device: { select: { id: true, label: true } },
  owner: { select: { id: true, displayName: true, email: true } },
  viewers: {
    select: {
      viewerId: true,
      acceptedAt: true,
      revokedAt: true,
      viewer: { select: { displayName: true, email: true } },
    },
  },
} satisfies Prisma.TrackingSessionInclude;

type SessionRow = Prisma.TrackingSessionGetPayload<{ include: typeof SESSION_INCLUDE }>;
type Role = 'OWNER' | 'VIEWER';

export interface CreateSessionInput {
  deviceId: string;
  viewerEmail: string;
  durationMinutes: number;
  historyEnabled: boolean;
}

export interface HistoryQuery {
  from?: Date;
  to?: Date;
  cursor?: string;
  limit: number;
}

function notFound(): AppHttpException {
  return new AppHttpException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, 'Session not found');
}

function notActive(session: { status: string; endReason: string | null }): AppHttpException {
  return new AppHttpException(
    HttpStatus.CONFLICT,
    ERROR_CODES.SESSION_NOT_ACTIVE,
    'This sharing session is not active',
    { status: session.status, endReason: session.endReason },
  );
}

/** Consent is never implied: the explicit confirmation flag must be true. */
function requireConfirmation(confirmed: boolean): void {
  if (!confirmed) {
    throw new AppHttpException(
      HttpStatus.BAD_REQUEST,
      ERROR_CODES.VALIDATION_FAILED,
      'Explicit confirmation is required',
    );
  }
}

export function toPointDto(point: {
  latitude: number;
  longitude: number;
  accuracyM: number;
  capturedAt: Date;
  receivedAt: Date;
}): LocationPointDto {
  return {
    latitude: point.latitude,
    longitude: point.longitude,
    accuracyM: point.accuracyM,
    capturedAt: point.capturedAt.toISOString(),
    receivedAt: point.receivedAt.toISOString(),
  };
}

/**
 * Consent-based sharing sessions. Access is decided per request from the database: only
 * the owner and an invited viewer who accepted can see anything, and coordinates only
 * flow while the session is ACTIVE (owner consent + viewer acceptance, not expired).
 * Roles (including ADMIN) never grant access. Non-participants get 404, not 403, so
 * session ids cannot be probed.
 */
@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly lifecycle: SharingLifecycleService,
    private readonly events: SharingEvents,
    private readonly notifications: NotificationsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  // ---- helpers -------------------------------------------------------------------------

  private roleOf(session: SessionRow, userId: string): Role | null {
    if (session.ownerId === userId) {
      return 'OWNER';
    }
    return session.viewers.some((v) => v.viewerId === userId) ? 'VIEWER' : null;
  }

  private viewerRow(session: SessionRow): SessionRow['viewers'][number] | undefined {
    return session.viewers[0];
  }

  toDto(session: SessionRow, role: Role): SharingSessionDto {
    const viewer = this.viewerRow(session);
    const accepted = Boolean(viewer?.acceptedAt);
    return {
      id: session.id,
      role,
      status: session.status,
      ownerConsented: session.grantedAt !== null,
      viewerAccepted: accepted,
      historyEnabled: session.historyEnabled,
      device: { id: session.device.id, label: session.device.label },
      owner: {
        displayName: session.owner.displayName,
        email: role === 'OWNER' ? session.owner.email : maskEmail(session.owner.email),
      },
      viewer:
        role === 'OWNER'
          ? {
              // The owner sees the address they typed; a name only once the viewer accepts.
              displayName: accepted ? (viewer?.viewer.displayName ?? null) : null,
              email: session.inviteeEmail ?? '',
            }
          : {
              displayName: viewer?.viewer.displayName ?? null,
              email: maskEmail(viewer?.viewer.email ?? ''),
            },
      createdAt: session.createdAt.toISOString(),
      inviteExpiresAt: session.inviteExpiresAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      endedAt: session.endedAt?.toISOString() ?? null,
      endReason: session.endReason,
    };
  }

  private async load(sessionId: string): Promise<SessionRow | null> {
    return this.prisma.trackingSession.findUnique({
      where: { id: sessionId },
      include: SESSION_INCLUDE,
    });
  }

  /** Loads a session the caller participates in, ending it first if its time is up. */
  private async loadForParticipant(
    sessionId: string,
    userId: string,
    requestId: string,
  ): Promise<{ session: SessionRow; role: Role }> {
    let session = await this.load(sessionId);
    const role = session ? this.roleOf(session, userId) : null;
    if (!session || !role) {
      throw notFound();
    }
    if (await this.lifecycle.expireIfDue(session, requestId)) {
      session = (await this.load(sessionId)) ?? session;
    }
    return { session, role };
  }

  /** True when the user may receive this session's coordinates right now. */
  canSeeLocation(session: SessionRow, userId: string, now = new Date()): boolean {
    if (session.status !== 'ACTIVE' || this.lifecycle.dueReason(session, now)) {
      return false;
    }
    if (session.ownerId === userId) {
      return true;
    }
    return session.viewers.some(
      (v) => v.viewerId === userId && v.acceptedAt !== null && v.revokedAt === null,
    );
  }

  private async emitStatus(session: SessionRow): Promise<void> {
    await this.events.status({
      sessionId: session.id,
      status: session.status,
      ownerConsented: session.grantedAt !== null,
      viewerAccepted: Boolean(this.viewerRow(session)?.acceptedAt),
    });
  }

  // ---- REST operations -----------------------------------------------------------------

  async create(
    auth: AuthContext,
    input: CreateSessionInput,
    meta: RequestMeta,
  ): Promise<SharingSessionDto> {
    const owner = await this.prisma.user.findUniqueOrThrow({
      where: { id: auth.userId },
      select: { email: true, verifiedAt: true, displayName: true },
    });
    if (!owner.verifiedAt) {
      throw new AppHttpException(
        HttpStatus.FORBIDDEN,
        ERROR_CODES.EMAIL_NOT_VERIFIED,
        'Verify your email address before sharing your location',
      );
    }
    const allowed = (SHARING_DURATION_MINUTES as readonly number[]).includes(input.durationMinutes);
    if (!allowed || input.durationMinutes > this.config.SESSION_MAX_MINUTES) {
      throw new AppHttpException(
        HttpStatus.BAD_REQUEST,
        ERROR_CODES.VALIDATION_FAILED,
        'Choose one of the offered sharing durations',
      );
    }
    const viewerEmail = normalizeEmail(input.viewerEmail);
    if (viewerEmail === owner.email) {
      throw new AppHttpException(
        HttpStatus.BAD_REQUEST,
        ERROR_CODES.VALIDATION_FAILED,
        "You can't invite your own email address",
      );
    }
    const device = await this.prisma.registeredDevice.findFirst({
      where: {
        id: input.deviceId,
        ownerId: auth.userId,
        revokedAt: null,
        enrollmentCredentialHash: { not: null },
      },
      select: { id: true },
    });
    if (!device) {
      throw new AppHttpException(
        HttpStatus.BAD_REQUEST,
        ERROR_CODES.VALIDATION_FAILED,
        'Choose one of your enrolled devices',
      );
    }

    await this.lifecycle.endMany(
      { ownerId: auth.userId, inviteExpiresAt: { lte: new Date() }, status: 'PENDING' },
      'INVITATION_EXPIRED',
      { actorId: null, requestId: meta.requestId },
    );
    const pending = await this.prisma.trackingSession.count({
      where: { ownerId: auth.userId, status: 'PENDING' },
    });
    if (pending >= PROPOSED_SHARING_DEFAULTS.maxPendingInvitations) {
      throw new AppHttpException(
        HttpStatus.TOO_MANY_REQUESTS,
        ERROR_CODES.RATE_LIMITED,
        'Too many open invitations. Wait for them to be answered or cancel one.',
      );
    }

    // The response is the same whether or not an account uses this email.
    const invitee = await this.prisma.user.findFirst({
      where: { email: viewerEmail, status: 'ACTIVE' },
      select: { id: true },
    });
    const now = Date.now();
    const expiresAt = new Date(now + input.durationMinutes * MINUTE_MS);
    const inviteExpiresAt = new Date(
      Math.min(now + PROPOSED_SHARING_DEFAULTS.invitationMinutes * MINUTE_MS, expiresAt.getTime()),
    );
    const { id: createdId } = await this.prisma.trackingSession.create({
      data: {
        ownerId: auth.userId,
        deviceId: device.id,
        expiresAt,
        inviteExpiresAt,
        historyEnabled: input.historyEnabled,
        inviteeEmail: viewerEmail,
        ...(invitee ? { viewers: { create: { viewerId: invitee.id } } } : {}),
      },
      select: { id: true },
    });
    // Loaded separately: Prisma runs include reads in parallel inside the nested-create transaction.
    const created = await this.prisma.trackingSession.findUniqueOrThrow({
      where: { id: createdId },
      include: SESSION_INCLUDE,
    });
    await this.audit.record({
      action: 'SHARING_SESSION_CREATED',
      resourceType: 'TrackingSession',
      resourceId: created.id,
      actorId: auth.userId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    if (invitee) {
      // Only the invitee is told; the owner's response is the same either way.
      await this.notifications.notify(invitee.id, {
        type: 'SHARE_INVITATION',
        sessionId: created.id,
        ownerName: owner.displayName,
        durationMinutes: input.durationMinutes,
        historyEnabled: input.historyEnabled,
        inviteExpiresAt: inviteExpiresAt.toISOString(),
      });
    }
    return this.toDto(created, 'OWNER');
  }

  /** Owner's explicit consent to share from the chosen device. */
  async grant(
    auth: AuthContext,
    sessionId: string,
    confirmed: boolean,
    meta: RequestMeta,
  ): Promise<SharingSessionDto> {
    requireConfirmation(confirmed);
    const { session, role } = await this.loadForParticipant(sessionId, auth.userId, meta.requestId);
    if (role !== 'OWNER') {
      throw notFound();
    }
    if (session.grantedAt) {
      return this.toDto(session, role); // idempotent
    }
    if (session.status !== 'PENDING') {
      throw notActive(session);
    }
    const owner = await this.prisma.user.findUniqueOrThrow({
      where: { id: auth.userId },
      select: { verifiedAt: true },
    });
    if (!owner.verifiedAt) {
      throw new AppHttpException(
        HttpStatus.FORBIDDEN,
        ERROR_CODES.EMAIL_NOT_VERIFIED,
        'Verify your email address before sharing your location',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      const device = await tx.registeredDevice.count({
        where: { id: session.deviceId, revokedAt: null, enrollmentCredentialHash: { not: null } },
      });
      if (device === 0) {
        throw notActive(session);
      }
      const accepted = Boolean(this.viewerRow(session)?.acceptedAt);
      const claimed = await tx.trackingSession.updateMany({
        where: { id: sessionId, status: 'PENDING', grantedAt: null },
        data: { grantedAt: new Date(), ...(accepted ? { status: 'ACTIVE' } : {}) },
      });
      if (claimed.count !== 1) {
        throw notActive(session);
      }
      await tx.consentRecord.create({
        data: {
          sessionId,
          actorId: auth.userId,
          action: 'GRANT',
          policyVersion: SHARING_POLICY_VERSION,
          scope: session.historyEnabled ? 'owner:live+history' : 'owner:live',
        },
      });
      await this.audit.record(
        {
          action: 'SHARING_CONSENT_GRANTED',
          resourceType: 'TrackingSession',
          resourceId: sessionId,
          actorId: auth.userId,
          outcome: 'SUCCESS',
          requestId: meta.requestId,
        },
        tx,
      );
    });
    // Reload outside the transaction (nested reads run in parallel and must not share it).
    const updated = await this.prisma.trackingSession.findUniqueOrThrow({
      where: { id: sessionId },
      include: SESSION_INCLUDE,
    });
    await this.emitStatus(updated);
    return this.toDto(updated, role);
  }

  /** The invited viewer accepts the stated scope. */
  async accept(
    auth: AuthContext,
    sessionId: string,
    confirmed: boolean,
    meta: RequestMeta,
  ): Promise<SharingSessionDto> {
    requireConfirmation(confirmed);
    const { session, role } = await this.loadForParticipant(sessionId, auth.userId, meta.requestId);
    if (role !== 'VIEWER') {
      throw notFound();
    }
    const viewer = this.viewerRow(session);
    if (viewer?.acceptedAt && !viewer.revokedAt) {
      return this.toDto(session, role); // idempotent (e.g. accepted in another tab)
    }
    if (session.status !== 'PENDING' || viewer?.revokedAt) {
      throw notActive(session);
    }
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.sessionViewer.updateMany({
        where: { sessionId, viewerId: auth.userId, acceptedAt: null, revokedAt: null },
        data: { acceptedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw notActive(session);
      }
      await tx.trackingSession.updateMany({
        where: { id: sessionId, status: 'PENDING', grantedAt: { not: null } },
        data: { status: 'ACTIVE' },
      });
      await tx.consentRecord.create({
        data: {
          sessionId,
          actorId: auth.userId,
          action: 'GRANT',
          policyVersion: SHARING_POLICY_VERSION,
          scope: session.historyEnabled ? 'viewer:accept:live+history' : 'viewer:accept:live',
        },
      });
      await this.audit.record(
        {
          action: 'SHARING_INVITATION_ACCEPTED',
          resourceType: 'TrackingSession',
          resourceId: sessionId,
          actorId: auth.userId,
          outcome: 'SUCCESS',
          requestId: meta.requestId,
        },
        tx,
      );
    });
    // Reload outside the transaction (nested reads run in parallel and must not share it).
    const updated = await this.prisma.trackingSession.findUniqueOrThrow({
      where: { id: sessionId },
      include: SESSION_INCLUDE,
    });
    await this.emitStatus(updated);
    return this.toDto(updated, role);
  }

  /** Owner stops sharing; a viewer declines or stops viewing (their own access). */
  async revoke(
    auth: AuthContext,
    sessionId: string,
    meta: RequestMeta,
  ): Promise<SharingSessionDto> {
    const { session, role } = await this.loadForParticipant(sessionId, auth.userId, meta.requestId);
    if (session.status === 'PENDING' || session.status === 'ACTIVE') {
      const reason =
        role === 'OWNER'
          ? 'OWNER_STOPPED'
          : this.viewerRow(session)?.acceptedAt
            ? 'VIEWER_LEFT'
            : 'DECLINED';
      await this.lifecycle.end(sessionId, reason, {
        actorId: auth.userId,
        requestId: meta.requestId,
      });
    }
    const updated = (await this.load(sessionId)) ?? session;
    return this.toDto(updated, role);
  }

  async list(auth: AuthContext, meta: RequestMeta): Promise<SharingSessionDto[]> {
    const since = new Date(Date.now() - DAY_MS);
    const rows = await this.prisma.trackingSession.findMany({
      where: {
        OR: [{ ownerId: auth.userId }, { viewers: { some: { viewerId: auth.userId } } }],
        AND: [{ OR: [{ status: { in: ['PENDING', 'ACTIVE'] } }, { endedAt: { gte: since } }] }],
      },
      include: SESSION_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const result: SharingSessionDto[] = [];
    for (const row of rows) {
      let session = row;
      if (await this.lifecycle.expireIfDue(row, meta.requestId)) {
        session = (await this.load(row.id)) ?? row;
      }
      const role = this.roleOf(session, auth.userId);
      if (role) {
        result.push(this.toDto(session, role));
      }
    }
    return result;
  }

  /** The caller's own sessions started within the retention window, with kept-point counts. */
  async trails(auth: AuthContext): Promise<TrailSummaryDto[]> {
    const cutoff = this.lifecycle.retentionCutoff();
    const rows = await this.prisma.trackingSession.findMany({
      where: { ownerId: auth.userId, createdAt: { gte: cutoff } },
      include: SESSION_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const stats = await this.prisma.locationPoint.groupBy({
      by: ['sessionId'],
      where: { sessionId: { in: rows.map((r) => r.id) }, capturedAt: { gte: cutoff } },
      _count: { _all: true },
      _min: { capturedAt: true },
      _max: { capturedAt: true },
    });
    const bySession = new Map(stats.map((s) => [s.sessionId, s]));
    const retentionMs = Date.now() - cutoff.getTime();
    return rows.map((row) => {
      const stat = bySession.get(row.id);
      const last = stat?._max.capturedAt ?? null;
      return {
        session: this.toDto(row, 'OWNER'),
        pointCount: stat?._count._all ?? 0,
        firstPointAt: stat?._min.capturedAt?.toISOString() ?? null,
        lastPointAt: last?.toISOString() ?? null,
        keptUntil: last ? new Date(last.getTime() + retentionMs).toISOString() : null,
      };
    });
  }

  async get(auth: AuthContext, sessionId: string, meta: RequestMeta): Promise<SharingSessionDto> {
    const { session, role } = await this.loadForParticipant(sessionId, auth.userId, meta.requestId);
    return this.toDto(session, role);
  }

  async latest(sessionId: string): Promise<LocationPointDto | null> {
    const point = await this.prisma.locationPoint.findFirst({
      where: { sessionId },
      orderBy: [{ capturedAt: 'desc' }, { id: 'desc' }],
    });
    return point ? toPointDto(point) : null;
  }

  async location(
    auth: AuthContext,
    sessionId: string,
    meta: RequestMeta,
  ): Promise<SessionLocationDto> {
    const { session } = await this.loadForParticipant(sessionId, auth.userId, meta.requestId);
    const point = this.canSeeLocation(session, auth.userId) ? await this.latest(sessionId) : null;
    return {
      sessionId,
      status: session.status,
      point,
      stale: point ? isLocationStale(new Date(point.capturedAt), new Date()) : false,
      staleAfterSeconds: PROPOSED_SHARING_DEFAULTS.staleAfterSeconds,
    };
  }

  /**
   * Opt-in trail. The owner can read their own trail until retention removes it; a viewer
   * only while the session is active. Without history consent there is no trail.
   */
  /**
   * Owner deletes the kept trail of a session that has ended. Points are removed for good;
   * open sessions are refused so a viewer's live view never changes under them.
   */
  async deleteHistory(
    auth: AuthContext,
    sessionId: string,
    meta: RequestMeta,
  ): Promise<{ deleted: number }> {
    const { session, role } = await this.loadForParticipant(sessionId, auth.userId, meta.requestId);
    if (role !== 'OWNER') {
      throw new AppHttpException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, 'Session not found');
    }
    if (session.status === 'PENDING' || session.status === 'ACTIVE') {
      throw new AppHttpException(
        HttpStatus.CONFLICT,
        ERROR_CODES.CONFLICT,
        'Stop the session before deleting its trail',
      );
    }
    const { count } = await this.prisma.locationPoint.deleteMany({ where: { sessionId } });
    await this.audit.record({
      action: 'LOCATION_HISTORY_DELETED',
      resourceType: 'TrackingSession',
      resourceId: sessionId,
      actorId: auth.userId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    return { deleted: count };
  }

  async history(
    auth: AuthContext,
    sessionId: string,
    query: HistoryQuery,
    meta: RequestMeta,
  ): Promise<{ items: LocationPointDto[]; meta: CursorPageMeta }> {
    const { session, role } = await this.loadForParticipant(sessionId, auth.userId, meta.requestId);
    const allowed =
      session.historyEnabled &&
      (role === 'OWNER' ? session.grantedAt !== null : this.canSeeLocation(session, auth.userId));
    if (!allowed) {
      throw new AppHttpException(
        HttpStatus.FORBIDDEN,
        ERROR_CODES.FORBIDDEN,
        session.historyEnabled
          ? 'The trail is only visible while the session is active'
          : 'This session was shared without history',
      );
    }
    if (query.cursor) {
      const owned = await this.prisma.locationPoint.count({
        where: { id: query.cursor, sessionId },
      });
      if (owned === 0) {
        throw new AppHttpException(
          HttpStatus.BAD_REQUEST,
          ERROR_CODES.VALIDATION_FAILED,
          'Invalid cursor',
        );
      }
    }
    const cutoff = this.lifecycle.retentionCutoff();
    const from = query.from && query.from > cutoff ? query.from : cutoff;
    const limit = Math.min(query.limit, PAGINATION.maxLimit);
    const rows = await this.prisma.locationPoint.findMany({
      where: {
        sessionId,
        capturedAt: { gte: from, ...(query.to ? { lte: query.to } : {}) },
      },
      orderBy: [{ capturedAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map(toPointDto),
      meta: { nextCursor: rows.length > limit && last ? last.id : null, limit },
    };
  }

  // ---- socket authorization ------------------------------------------------------------

  /**
   * Socket subscription check. The owner may follow a pending or active session (to learn
   * when it starts); a viewer only after accepting. Coordinates are still only sent while
   * the session is ACTIVE, re-checked before every emit.
   */
  async authorizeSubscription(
    userId: string,
    sessionId: string,
    requestId: string,
  ): Promise<
    | {
        ok: true;
        status: SharingSessionDto['status'];
        latest: LocationPointDto | null;
        stale: boolean;
      }
    | { ok: false; code: ErrorCode }
  > {
    let session = await this.load(sessionId);
    const role = session ? this.roleOf(session, userId) : null;
    if (!session || !role) {
      return { ok: false, code: ERROR_CODES.NOT_FOUND };
    }
    if (await this.lifecycle.expireIfDue(session, requestId)) {
      session = (await this.load(sessionId)) ?? session;
    }
    const viewer = session.viewers.find((v) => v.viewerId === userId);
    const open = session.status === 'PENDING' || session.status === 'ACTIVE';
    const accepted = role === 'OWNER' || (viewer?.acceptedAt != null && viewer.revokedAt === null);
    if (!open || !accepted) {
      return { ok: false, code: ERROR_CODES.SESSION_NOT_ACTIVE };
    }
    const latest = this.canSeeLocation(session, userId) ? await this.latest(sessionId) : null;
    return {
      ok: true,
      status: session.status,
      latest,
      stale: latest ? isLocationStale(new Date(latest.capturedAt), new Date()) : false,
    };
  }

  /** Users allowed to receive this session's coordinates at this moment. */
  async locationAudience(sessionId: string): Promise<Set<string>> {
    const session = await this.load(sessionId);
    if (!session) {
      return new Set();
    }
    const users = [session.ownerId, ...session.viewers.map((v) => v.viewerId)];
    return new Set(users.filter((id) => this.canSeeLocation(session, id)));
  }

  /** Users still participating in an open session (for status events). */
  async statusAudience(sessionId: string): Promise<Set<string>> {
    const session = await this.load(sessionId);
    if (!session || (session.status !== 'PENDING' && session.status !== 'ACTIVE')) {
      return new Set();
    }
    const viewers = session.viewers
      .filter((v) => v.acceptedAt !== null && v.revokedAt === null)
      .map((v) => v.viewerId);
    return new Set([session.ownerId, ...viewers]);
  }
}
