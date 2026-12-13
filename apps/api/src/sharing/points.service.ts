import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@tracegh/constants';
import type { PointIngestResultDto } from '@tracegh/types';
import { assessLocationFix } from '@tracegh/validators';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { AppHttpException } from '../common/app-http.exception.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DevicesService } from './devices.service.js';
import { toPointDto } from './sessions.service.js';
import { SharingEvents } from './sharing-events.js';
import { SharingLifecycleService } from './sharing-lifecycle.service.js';

export interface PointInput {
  latitude: number;
  longitude: number;
  accuracyM: number;
  capturedAt: Date;
  clientEventId: string;
}

function credentialRequired(): AppHttpException {
  return new AppHttpException(
    HttpStatus.FORBIDDEN,
    ERROR_CODES.DEVICE_CREDENTIAL_REQUIRED,
    'Only the enrolled device chosen for this session can send its location',
  );
}

/**
 * Point ingestion over REST (idempotent by clientEventId). Accepted only from the owner's
 * enrolled device credential for that session, while the session is ACTIVE. Coordinates
 * are never logged or audited.
 */
@Injectable()
export class PointsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly devices: DevicesService,
    private readonly lifecycle: SharingLifecycleService,
    private readonly events: SharingEvents,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async ingest(
    auth: AuthContext,
    sessionId: string,
    deviceCookie: string | undefined,
    input: PointInput,
    meta: RequestMeta,
  ): Promise<PointIngestResultDto> {
    const session = await this.prisma.trackingSession.findFirst({
      where: { id: sessionId, ownerId: auth.userId },
      select: {
        id: true,
        ownerId: true,
        deviceId: true,
        status: true,
        expiresAt: true,
        inviteExpiresAt: true,
        grantedAt: true,
        historyEnabled: true,
        endReason: true,
      },
    });
    if (!session) {
      // Viewers and strangers cannot write to someone else's session.
      throw new AppHttpException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, 'Session not found');
    }
    const device = await this.devices.verify(deviceCookie, auth.userId);
    if (device?.deviceId !== session.deviceId) {
      throw credentialRequired();
    }

    const duplicate = await this.prisma.locationPoint.findUnique({
      where: { sessionId_clientEventId: { sessionId, clientEventId: input.clientEventId } },
      select: { receivedAt: true },
    });
    if (duplicate) {
      return { status: 'DUPLICATE', receivedAt: duplicate.receivedAt.toISOString() };
    }

    if (await this.lifecycle.expireIfDue(session, meta.requestId)) {
      throw this.notActive('EXPIRED');
    }
    if (session.status !== 'ACTIVE' || !session.grantedAt) {
      throw this.notActive(session.status);
    }

    const now = new Date();
    const reason =
      assessLocationFix(input, now) ??
      // Nothing captured before the owner consented is ever accepted.
      (input.capturedAt < session.grantedAt ? 'STALE' : null);
    if (reason) {
      throw new AppHttpException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ERROR_CODES.LOCATION_REJECTED,
        'Location rejected',
        { reason },
      );
    }

    const latest = await this.prisma.locationPoint.findFirst({
      where: { sessionId },
      orderBy: [{ capturedAt: 'desc' }, { id: 'desc' }],
      select: { capturedAt: true, receivedAt: true },
    });
    if (latest && input.capturedAt <= latest.capturedAt) {
      return { status: 'OUT_OF_ORDER', receivedAt: now.toISOString() };
    }
    const minIntervalMs = this.config.SHARING_MIN_POINT_INTERVAL_SECONDS * 1000;
    if (latest && now.getTime() - latest.receivedAt.getTime() < minIntervalMs) {
      const retryAfter = Math.ceil(
        (minIntervalMs - (now.getTime() - latest.receivedAt.getTime())) / 1000,
      );
      throw new AppHttpException(
        HttpStatus.TOO_MANY_REQUESTS,
        ERROR_CODES.RATE_LIMITED,
        'Location updates are arriving too often',
        { retryAfterSeconds: retryAfter },
      );
    }

    let created;
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const point = await tx.locationPoint.create({
          data: {
            sessionId,
            deviceId: session.deviceId,
            latitude: input.latitude,
            longitude: input.longitude,
            accuracyM: input.accuracyM,
            capturedAt: input.capturedAt,
            receivedAt: now,
            clientEventId: input.clientEventId,
          },
        });
        if (!session.historyEnabled) {
          // No history consent: keep only the latest point during the active session.
          await tx.locationPoint.deleteMany({ where: { sessionId, id: { not: point.id } } });
        }
        await tx.registeredDevice.update({
          where: { id: session.deviceId },
          // Only the capture time of kept history is remembered, never its coordinates.
          data: session.historyEnabled
            ? { lastSeenAt: now, lastKeptPointAt: input.capturedAt }
            : { lastSeenAt: now },
        });
        return point;
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return { status: 'DUPLICATE', receivedAt: now.toISOString() };
      }
      throw error;
    }

    await this.events.location(sessionId, toPointDto(created));
    return { status: 'ACCEPTED', receivedAt: created.receivedAt.toISOString() };
  }

  private notActive(status: string): AppHttpException {
    return new AppHttpException(
      HttpStatus.CONFLICT,
      ERROR_CODES.SESSION_NOT_ACTIVE,
      'This sharing session is not active',
      { status },
    );
  }
}
