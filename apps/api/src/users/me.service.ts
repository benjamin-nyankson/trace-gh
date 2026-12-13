import { HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ERROR_CODES } from '@tracegh/constants';
import type { AuthSessionDto, UserProfileDto } from '@tracegh/types';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { PasswordService } from '../auth/password.service.js';
import { loadProfile } from '../auth/profile.js';
import { RefreshSessionService } from '../auth/refresh-session.service.js';
import { AppHttpException } from '../common/app-http.exception.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DevicesService } from '../sharing/devices.service.js';
import { SharingLifecycleService } from '../sharing/sharing-lifecycle.service.js';
import type { UpdateProfileDto } from './me.dto.js';

const iso = (date: Date | null): string | null => date?.toISOString() ?? null;

/** Self-service account operations. Every query is scoped to the caller's own user ID. */
@Injectable()
export class MeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: RefreshSessionService,
    private readonly audit: AuditService,
    private readonly devices: DevicesService,
    private readonly lifecycle: SharingLifecycleService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async updateProfile(
    auth: AuthContext,
    dto: UpdateProfileDto,
    meta: RequestMeta,
  ): Promise<UserProfileDto> {
    const data = {
      ...(dto.displayName !== undefined ? { displayName: dto.displayName } : {}),
      ...(dto.historyByDefault !== undefined ? { historyByDefault: dto.historyByDefault } : {}),
      ...(dto.saveLookupsByDefault !== undefined
        ? { saveLookupsByDefault: dto.saveLookupsByDefault }
        : {}),
      ...(dto.notifyReviews !== undefined ? { notifyReviews: dto.notifyReviews } : {}),
      ...(dto.notifySharing !== undefined ? { notifySharing: dto.notifySharing } : {}),
    };
    if (Object.keys(data).length > 0) {
      await this.prisma.user.update({ where: { id: auth.userId }, data });
      await this.audit.record({
        action: 'ACCOUNT_UPDATED',
        resourceType: 'User',
        resourceId: auth.userId,
        actorId: auth.userId,
        outcome: 'SUCCESS',
        requestId: meta.requestId,
      });
    }
    return this.profile(auth.userId);
  }

  /**
   * Signs out every other sign-in session and ends open shares that run on other devices
   * (approved on screen 04). The share on this browser's own device, if any, continues.
   */
  async signOutOthers(
    auth: AuthContext,
    deviceCookie: string | undefined,
    meta: RequestMeta,
  ): Promise<{ signedOut: number; sharesEnded: number }> {
    const others = await this.prisma.refreshSession.findMany({
      where: { userId: auth.userId, revokedAt: null, familyId: { not: auth.familyId } },
      distinct: ['familyId'],
      select: { familyId: true },
    });
    await this.prisma.refreshSession.updateMany({
      where: { userId: auth.userId, revokedAt: null, familyId: { not: auth.familyId } },
      data: { revokedAt: new Date() },
    });
    const thisDevice = await this.devices.verify(deviceCookie, auth.userId);
    const sharesEnded = await this.lifecycle.endMany(
      {
        ownerId: auth.userId,
        ...(thisDevice ? { deviceId: { not: thisDevice.deviceId } } : {}),
      },
      'OWNER_STOPPED',
      { actorId: auth.userId, requestId: meta.requestId },
    );
    await this.audit.record({
      action: 'AUTH_SIGN_OUT_OTHERS',
      resourceType: 'RefreshSession',
      actorId: auth.userId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    return { signedOut: others.length, sharesEnded };
  }

  async changePassword(
    auth: AuthContext,
    currentPassword: string,
    newPassword: string,
    deviceCookie: string | undefined,
    meta: RequestMeta,
  ): Promise<{ signedOut: number; sharesEnded: number }> {
    const user = await this.prisma.user.findUnique({
      where: { id: auth.userId },
      select: { passwordHash: true },
    });
    if (!user?.passwordHash) {
      throw new AppHttpException(
        HttpStatus.BAD_REQUEST,
        ERROR_CODES.VALIDATION_FAILED,
        'This account signs in with Google and has no password to change',
      );
    }
    if (!(await this.passwords.verify(user.passwordHash, currentPassword))) {
      await this.audit.record({
        action: 'ACCOUNT_PASSWORD_CHANGED',
        resourceType: 'User',
        resourceId: auth.userId,
        actorId: auth.userId,
        outcome: 'FAILURE',
        requestId: meta.requestId,
      });
      throw this.reauthRequired('Current password is incorrect');
    }
    await this.prisma.user.update({
      where: { id: auth.userId },
      data: { passwordHash: await this.passwords.hash(newPassword) },
    });
    await this.audit.record({
      action: 'ACCOUNT_PASSWORD_CHANGED',
      resourceType: 'User',
      resourceId: auth.userId,
      actorId: auth.userId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    return this.signOutOthers(auth, deviceCookie, meta);
  }

  async profile(userId: string): Promise<UserProfileDto> {
    const profile = await loadProfile(this.prisma, userId);
    if (!profile) {
      throw new NotFoundException();
    }
    return profile;
  }

  listSessions(auth: AuthContext): Promise<AuthSessionDto[]> {
    return this.sessions.listActive(auth.userId, auth.familyId);
  }

  /** Unknown and other users' sessions are indistinguishable (404). */
  async revokeSession(auth: AuthContext, sessionId: string, meta: RequestMeta): Promise<void> {
    const revoked = await this.sessions.revokeFamilyForUser(auth.userId, sessionId);
    await this.audit.record({
      action: 'AUTH_SESSION_REVOKE',
      resourceType: 'RefreshSession',
      resourceId: sessionId,
      actorId: auth.userId,
      outcome: revoked ? 'SUCCESS' : 'DENIED',
      requestId: meta.requestId,
    });
    if (!revoked) {
      throw new NotFoundException();
    }
  }

  /**
   * Password accounts must confirm their password. OAuth-only accounts must have signed
   * in within REAUTH_WINDOW_MINUTES (re-run Google sign-in otherwise).
   */
  async reauthenticate(auth: AuthContext, password: string | undefined): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: auth.userId },
      select: { passwordHash: true },
    });
    if (!user) {
      throw new NotFoundException();
    }
    if (user.passwordHash) {
      if (password && (await this.passwords.verify(user.passwordHash, password))) {
        return;
      }
      throw this.reauthRequired('Password confirmation failed');
    }
    const signedInAt = await this.sessions.familyAuthenticatedAt(auth.familyId);
    const windowMs = this.config.REAUTH_WINDOW_MINUTES * 60_000;
    if (!signedInAt || Date.now() - signedInAt.getTime() > windowMs) {
      throw this.reauthRequired('Sign in again to confirm this action');
    }
  }

  async exportData(auth: AuthContext, meta: RequestMeta): Promise<Record<string, unknown>> {
    const userId = auth.userId;
    const [
      profile,
      sessions,
      devices,
      ownedSessions,
      invitations,
      lookups,
      reports,
      disputes,
      lost,
      notes,
      scenarios,
    ] = await Promise.all([
      this.profile(userId),
      this.sessions.listActive(userId, auth.familyId),
      this.prisma.registeredDevice.findMany({
        where: { ownerId: userId },
        select: {
          id: true,
          label: true,
          platformLabel: true,
          lastSeenAt: true,
          revokedAt: true,
          createdAt: true,
        },
      }),
      this.prisma.trackingSession.findMany({
        where: { ownerId: userId },
        select: {
          id: true,
          deviceId: true,
          status: true,
          expiresAt: true,
          historyEnabled: true,
          createdAt: true,
          consentRecords: {
            where: { actorId: userId },
            select: { action: true, policyVersion: true, scope: true, recordedAt: true },
          },
          locationPoints: {
            select: { latitude: true, longitude: true, accuracyM: true, capturedAt: true },
          },
        },
      }),
      this.prisma.sessionViewer.findMany({
        where: { viewerId: userId },
        select: { sessionId: true, acceptedAt: true, revokedAt: true, createdAt: true },
      }),
      this.prisma.lookupHistory.findMany({
        where: { userId },
        select: {
          kind: true,
          maskedNumber: true,
          originalProvider: true,
          reportLabel: true,
          createdAt: true,
        },
      }),
      this.prisma.fraudReport.findMany({
        where: { reporterId: userId },
        select: {
          id: true,
          reference: true,
          maskedNumber: true,
          category: true,
          description: true,
          regionCode: true,
          redactedNumberCount: true,
          status: true,
          incidentAt: true,
          correctedAt: true,
          reviewedAt: true,
          reReviewRequestedAt: true,
          withdrawnAt: true,
          setAsideAt: true,
          createdAt: true,
          // The reporter sees a moderator's reason only when the report was not approved.
          reviews: {
            where: { decision: 'REJECT' },
            select: { decision: true, reason: true, createdAt: true },
          },
        },
      }),
      this.prisma.reportDispute.findMany({
        where: { requesterId: userId },
        select: {
          id: true,
          reference: true,
          maskedNumber: true,
          reason: true,
          status: true,
          decisionReason: true,
          createdAt: true,
          resolvedAt: true,
        },
      }),
      this.prisma.lostDeviceReport.findMany({
        where: { ownerId: userId },
        select: {
          id: true,
          deviceId: true,
          status: true,
          notes: true,
          resolutionNote: true,
          resolvedAt: true,
          createdAt: true,
        },
      }),
      this.prisma.notification.findMany({
        where: { userId },
        select: { type: true, safePayload: true, readAt: true, createdAt: true },
      }),
      this.prisma.simulationScenario.findMany({
        where: { ownerId: userId },
        select: { id: true, name: true, seed: true, configuration: true, createdAt: true },
      }),
    ]);

    await this.audit.record({
      action: 'ACCOUNT_EXPORT',
      resourceType: 'User',
      resourceId: userId,
      actorId: userId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });

    return {
      exportedAt: new Date().toISOString(),
      profile,
      signInSessions: sessions,
      devices: devices.map((d) => ({
        ...d,
        lastSeenAt: iso(d.lastSeenAt),
        revokedAt: iso(d.revokedAt),
        createdAt: d.createdAt.toISOString(),
      })),
      sharingSessions: ownedSessions,
      viewerInvitations: invitations,
      lookupHistory: lookups,
      fraudReports: reports,
      reportDisputes: disputes,
      lostDeviceReports: lost,
      notifications: notes,
      simulationScenarios: scenarios,
    };
  }

  /**
   * Deletes the account. Owned data cascades; audit, consent and moderation records are
   * pseudonymised (actor set to NULL). Runs in one transaction.
   */
  async deleteAccount(auth: AuthContext, meta: RequestMeta): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.auditLog.updateMany({
        where: { resourceType: 'User', resourceId: auth.userId },
        data: { resourceId: null },
      });
      await tx.user.delete({ where: { id: auth.userId } });
      await this.audit.record(
        {
          action: 'ACCOUNT_DELETED',
          resourceType: 'User',
          outcome: 'SUCCESS',
          requestId: meta.requestId,
        },
        tx,
      );
    });
  }

  private reauthRequired(message: string): AppHttpException {
    return new AppHttpException(
      HttpStatus.FORBIDDEN,
      ERROR_CODES.REAUTHENTICATION_REQUIRED,
      message,
    );
  }
}
