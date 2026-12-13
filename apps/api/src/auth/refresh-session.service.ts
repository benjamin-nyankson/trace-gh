import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthSessionDto } from '@tracegh/types';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { hmacSha256, randomToken } from '../common/crypto.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface IssuedRefresh {
  token: string;
  familyId: string;
  expiresAt: Date;
}

export type RotationResult =
  | { status: 'rotated'; userId: string; refresh: IssuedRefresh }
  | { status: 'invalid' | 'expired' }
  | { status: 'reused'; userId: string; familyId: string };

/**
 * Opaque refresh tokens with rotation and reuse detection. Only an HMAC of each token is
 * stored. Presenting an already-rotated token revokes the whole family (one sign-in).
 */
@Injectable()
export class RefreshSessionService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private hashToken(token: string): string {
    return hmacSha256(this.config.REFRESH_SECRET, token);
  }

  private expiry(): Date {
    return new Date(Date.now() + this.config.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  }

  /** Starts a sign-in. `platformLabel` is a coarse browser and OS label, never an IP or place. */
  async issue(
    userId: string,
    platformLabel: string | null = null,
    familyId: string = randomUUID(),
  ): Promise<IssuedRefresh> {
    const token = randomToken(32);
    const expiresAt = this.expiry();
    await this.prisma.refreshSession.create({
      data: { userId, familyId, tokenHash: this.hashToken(token), expiresAt, platformLabel },
    });
    return { token, familyId, expiresAt };
  }

  async rotate(token: string): Promise<RotationResult> {
    const tokenHash = this.hashToken(token);
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.refreshSession.findUnique({ where: { tokenHash } });
      if (!current) {
        return { status: 'invalid' } as const;
      }

      const revokeFamily = async (): Promise<RotationResult> => {
        await tx.refreshSession.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { status: 'reused', userId: current.userId, familyId: current.familyId };
      };

      if (current.revokedAt) {
        return revokeFamily();
      }
      if (current.expiresAt <= now) {
        return { status: 'expired' } as const;
      }

      // Atomic claim: a concurrent second use of the same token finds nothing to claim.
      const claimed = await tx.refreshSession.updateMany({
        where: { id: current.id, revokedAt: null },
        data: { revokedAt: now },
      });
      if (claimed.count === 0) {
        return revokeFamily();
      }

      const next = randomToken(32);
      const expiresAt = this.expiry();
      await tx.refreshSession.create({
        data: {
          userId: current.userId,
          familyId: current.familyId,
          tokenHash: this.hashToken(next),
          expiresAt,
          platformLabel: current.platformLabel,
        },
      });
      return {
        status: 'rotated',
        userId: current.userId,
        refresh: { token: next, familyId: current.familyId, expiresAt },
      } as const;
    });
  }

  /** Revokes the family a refresh token belongs to. Returns the owner, if any. */
  async revokeByToken(token: string): Promise<{ userId: string; familyId: string } | null> {
    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash: this.hashToken(token) },
      select: { userId: true, familyId: true },
    });
    if (!session) {
      return null;
    }
    await this.revokeFamily(session.familyId);
    return session;
  }

  async revokeFamily(familyId: string): Promise<number> {
    const result = await this.prisma.refreshSession.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }

  /** Object-level authorization: only revokes a family owned by `userId`. */
  async revokeFamilyForUser(userId: string, familyId: string): Promise<boolean> {
    const result = await this.prisma.refreshSession.updateMany({
      where: { userId, familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count > 0;
  }

  async isFamilyActive(userId: string, familyId: string): Promise<boolean> {
    const count = await this.prisma.refreshSession.count({
      where: { userId, familyId, revokedAt: null, expiresAt: { gt: new Date() } },
    });
    return count > 0;
  }

  /** When the user originally signed in for this family (first session's creation time). */
  async familyAuthenticatedAt(familyId: string): Promise<Date | null> {
    const first = await this.prisma.refreshSession.findFirst({
      where: { familyId },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    });
    return first?.createdAt ?? null;
  }

  async listActive(userId: string, currentFamilyId: string): Promise<AuthSessionDto[]> {
    const active = await this.prisma.refreshSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { familyId: true, expiresAt: true, platformLabel: true },
    });
    const families = [...new Map(active.map((s) => [s.familyId, s])).values()];
    const started = await this.prisma.refreshSession.groupBy({
      by: ['familyId'],
      where: { familyId: { in: families.map((f) => f.familyId) } },
      _min: { createdAt: true },
    });
    const startedAt = new Map(started.map((g) => [g.familyId, g._min.createdAt]));
    return families.map((family) => ({
      id: family.familyId,
      createdAt: (startedAt.get(family.familyId) ?? family.expiresAt).toISOString(),
      expiresAt: family.expiresAt.toISOString(),
      current: family.familyId === currentFamilyId,
      platformLabel: family.platformLabel,
    }));
  }
}
