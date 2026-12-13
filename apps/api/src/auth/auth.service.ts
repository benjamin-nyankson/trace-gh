import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { UserProfileDto } from '@tracegh/types';
import { normalizeEmail } from '@tracegh/validators';
import { AuditService } from '../audit/audit.service.js';
import { coarseUserAgentLabel } from '../common/user-agent.js';
import { Prisma } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RequestMeta } from './auth-context.js';
import type { LoginDto, RegisterDto } from './dto/auth.dto.js';
import { PasswordService } from './password.service.js';
import { loadProfile } from './profile.js';
import { RefreshSessionService } from './refresh-session.service.js';
import { TokenService } from './token.service.js';

export interface IssuedSession {
  accessToken: string;
  accessTokenExpiresAt: Date;
  refreshToken: string;
  refreshExpiresAt: Date;
}

export interface SignedIn {
  profile: UserProfileDto;
  session: IssuedSession;
}

const INVALID_CREDENTIALS = 'Invalid email or password';
const SESSION_EXPIRED = 'Session expired';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly sessions: RefreshSessionService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async register(dto: RegisterDto, meta: RequestMeta): Promise<SignedIn> {
    const email = normalizeEmail(dto.email);
    const passwordHash = await this.passwords.hash(dto.password);
    let userId: string;
    try {
      const user = await this.prisma.user.create({
        data: { email, passwordHash, displayName: dto.displayName.trim() },
        select: { id: true },
      });
      userId = user.id;
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        await this.audit.record({
          action: 'AUTH_REGISTER',
          resourceType: 'User',
          outcome: 'FAILURE',
          requestId: meta.requestId,
        });
        throw new ConflictException('An account cannot be created with these details');
      }
      throw error;
    }
    await this.audit.record({
      action: 'AUTH_REGISTER',
      resourceType: 'User',
      resourceId: userId,
      actorId: userId,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    return {
      profile: await this.requireProfile(userId),
      session: await this.issueSession(userId, meta),
    };
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<SignedIn> {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(dto.email) },
      select: { id: true, passwordHash: true, status: true },
    });
    const valid = user?.passwordHash
      ? await this.passwords.verify(user.passwordHash, dto.password)
      : await this.passwords.verifyDummy(dto.password);

    if (!user || !valid) {
      await this.audit.record({
        action: 'AUTH_LOGIN',
        resourceType: 'User',
        // No actor on a failed sign-in, so the audit log never reveals which emails have
        // accounts (approved on screen 22).
        actorId: null,
        outcome: 'FAILURE',
        requestId: meta.requestId,
      });
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    if (user.status !== 'ACTIVE') {
      await this.audit.record({
        action: 'AUTH_LOGIN',
        resourceType: 'User',
        actorId: user.id,
        outcome: 'DENIED',
        requestId: meta.requestId,
      });
      throw new ForbiddenException('Account is suspended');
    }

    await this.audit.record({
      action: 'AUTH_LOGIN',
      resourceType: 'User',
      actorId: user.id,
      outcome: 'SUCCESS',
      requestId: meta.requestId,
    });
    await this.notifications.notify(user.id, {
      type: 'NEW_SIGN_IN',
      platformLabel: coarseUserAgentLabel(meta.userAgent),
      method: 'PASSWORD',
    });
    return {
      profile: await this.requireProfile(user.id),
      session: await this.issueSession(user.id, meta),
    };
  }

  async refresh(refreshToken: string | undefined, meta: RequestMeta): Promise<IssuedSession> {
    if (!refreshToken) {
      throw new UnauthorizedException(SESSION_EXPIRED);
    }
    const result = await this.sessions.rotate(refreshToken);
    if (result.status === 'reused') {
      await this.audit.record({
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        resourceType: 'RefreshSession',
        resourceId: result.familyId,
        actorId: result.userId,
        outcome: 'DENIED',
        requestId: meta.requestId,
      });
      throw new UnauthorizedException(SESSION_EXPIRED);
    }
    if (result.status !== 'rotated') {
      throw new UnauthorizedException(SESSION_EXPIRED);
    }

    const user = await this.prisma.user.findUnique({
      where: { id: result.userId },
      select: { status: true },
    });
    if (user?.status !== 'ACTIVE') {
      await this.sessions.revokeFamily(result.refresh.familyId);
      throw new UnauthorizedException(SESSION_EXPIRED);
    }
    const access = await this.tokens.signAccess({
      userId: result.userId,
      familyId: result.refresh.familyId,
    });
    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt,
      refreshToken: result.refresh.token,
      refreshExpiresAt: result.refresh.expiresAt,
    };
  }

  /** Revokes the sign-in identified by the refresh cookie or, failing that, the access cookie. */
  async logout(
    refreshToken: string | undefined,
    accessToken: string | undefined,
    meta: RequestMeta,
  ): Promise<void> {
    let revoked: { userId: string; familyId: string } | null = null;
    if (refreshToken) {
      revoked = await this.sessions.revokeByToken(refreshToken);
    }
    if (!revoked && accessToken) {
      const claims = await this.tokens.verifyAccess(accessToken);
      if (claims) {
        await this.sessions.revokeFamilyForUser(claims.userId, claims.familyId);
        revoked = claims;
      }
    }
    if (revoked) {
      await this.audit.record({
        action: 'AUTH_LOGOUT',
        resourceType: 'RefreshSession',
        resourceId: revoked.familyId,
        actorId: revoked.userId,
        outcome: 'SUCCESS',
        requestId: meta.requestId,
      });
    }
  }

  async issueSession(userId: string, meta: RequestMeta): Promise<IssuedSession> {
    const refresh = await this.sessions.issue(userId, coarseUserAgentLabel(meta.userAgent));
    const access = await this.tokens.signAccess({ userId, familyId: refresh.familyId });
    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt,
      refreshToken: refresh.token,
      refreshExpiresAt: refresh.expiresAt,
    };
  }

  private async requireProfile(userId: string): Promise<UserProfileDto> {
    const profile = await loadProfile(this.prisma, userId);
    if (!profile) {
      throw new UnauthorizedException('Authentication required');
    }
    return profile;
  }
}
