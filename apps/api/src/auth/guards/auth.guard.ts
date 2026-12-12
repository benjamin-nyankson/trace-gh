import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { APP_CONFIG, type AppConfig } from '../../config/env.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { cookieNames, readCookie } from '../cookies.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { RefreshSessionService } from '../refresh-session.service.js';
import { TokenService } from '../token.service.js';

/**
 * Global authentication. Verifies the access-token cookie, then re-reads the user and
 * session family from the database on every request so that logout, revocation,
 * suspension and deletion take effect immediately. Never trusts client-supplied roles.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly sessions: RefreshSessionService,
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return true;
    }
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const token = readCookie(request.cookies, cookieNames(this.config).access);
    const claims = token ? await this.tokens.verifyAccess(token) : null;
    if (!claims) {
      throw new UnauthorizedException('Authentication required');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: claims.userId },
      select: { id: true, role: true, status: true },
    });
    if (
      user?.status !== 'ACTIVE' ||
      !(await this.sessions.isFamilyActive(user.id, claims.familyId))
    ) {
      throw new UnauthorizedException('Authentication required');
    }

    request.auth = { userId: user.id, role: user.role, familyId: claims.familyId };
    return true;
  }
}
