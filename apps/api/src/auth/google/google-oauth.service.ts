import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { type OAuthResultReason, PROPOSED_AUTH_DEFAULTS } from '@tracegh/constants';
import { normalizeEmail } from '@tracegh/validators';
import { AuditService } from '../../audit/audit.service.js';
import { randomToken, safeEqual } from '../../common/crypto.js';
import { coarseUserAgentLabel } from '../../common/user-agent.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { RequestMeta } from '../auth-context.js';
import { TokenService } from '../token.service.js';
import {
  GOOGLE_OAUTH_CLIENT,
  type GoogleIdentity,
  type GoogleOAuthClient,
} from './google-oauth.client.js';

export const GOOGLE_PROVIDER = 'google';
export const OAUTH_STATE_TTL_MS = PROPOSED_AUTH_DEFAULTS.oauthStateMinutes * 60_000;

export type OAuthCompletion =
  { kind: 'success'; userId: string } | { kind: 'error'; reason: OAuthResultReason };

export interface OAuthCallbackQuery {
  code?: string | undefined;
  state?: string | undefined;
  error?: string | undefined;
}

/**
 * Google sign-in: authorization code flow with state, nonce and PKCE (S256).
 * Accounts are never linked by email alone: an unknown Google identity whose email
 * matches an existing account is refused (`account_exists`).
 */
@Injectable()
export class GoogleOAuthService {
  private readonly logger = new Logger(GoogleOAuthService.name);

  constructor(
    @Inject(GOOGLE_OAUTH_CLIENT) private readonly client: GoogleOAuthClient,
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  isConfigured(): boolean {
    return this.client.isConfigured();
  }

  async start(): Promise<{ redirectUrl: string; stateCookie: string }> {
    const state = randomToken(32);
    const nonce = randomToken(32);
    const codeVerifier = randomToken(48);
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    const stateCookie = await this.tokens.signOAuthState(
      { state, nonce, codeVerifier },
      PROPOSED_AUTH_DEFAULTS.oauthStateMinutes,
    );
    return {
      redirectUrl: this.client.authorizationUrl({ state, nonce, codeChallenge }),
      stateCookie,
    };
  }

  async complete(
    query: OAuthCallbackQuery,
    stateCookie: string | undefined,
    meta: RequestMeta,
  ): Promise<OAuthCompletion> {
    if (query.error) {
      return { kind: 'error', reason: 'oauth_denied' };
    }
    const saved = stateCookie ? await this.tokens.verifyOAuthState(stateCookie) : null;
    if (!saved || !query.state || !query.code || !safeEqual(saved.state, query.state)) {
      await this.record('AUTH_OAUTH_LOGIN', 'DENIED', meta);
      return { kind: 'error', reason: 'oauth_state_invalid' };
    }

    let identity: GoogleIdentity;
    try {
      identity = await this.client.exchangeAndVerify({
        code: query.code,
        codeVerifier: saved.codeVerifier,
        nonce: saved.nonce,
      });
    } catch (error: unknown) {
      this.logger.warn(
        `Google sign-in failed (${error instanceof Error ? error.name : 'UNKNOWN'})`,
      );
      await this.record('AUTH_OAUTH_LOGIN', 'FAILURE', meta);
      return { kind: 'error', reason: 'oauth_failed' };
    }
    if (!identity.emailVerified) {
      return { kind: 'error', reason: 'email_unverified' };
    }
    return this.signInOrRegister(identity, meta);
  }

  private async signInOrRegister(
    identity: GoogleIdentity,
    meta: RequestMeta,
  ): Promise<OAuthCompletion> {
    const linked = await this.prisma.oAuthIdentity.findUnique({
      where: { provider_subject: { provider: GOOGLE_PROVIDER, subject: identity.subject } },
      select: { user: { select: { id: true, status: true } } },
    });
    if (linked) {
      if (linked.user.status !== 'ACTIVE') {
        await this.record('AUTH_OAUTH_LOGIN', 'DENIED', meta, linked.user.id);
        return { kind: 'error', reason: 'account_suspended' };
      }
      await this.record('AUTH_OAUTH_LOGIN', 'SUCCESS', meta, linked.user.id);
      await this.notifications.notify(linked.user.id, {
        type: 'NEW_SIGN_IN',
        platformLabel: coarseUserAgentLabel(meta.userAgent),
        method: 'GOOGLE',
      });
      return { kind: 'success', userId: linked.user.id };
    }

    const email = normalizeEmail(identity.email);
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      await this.audit.record({
        action: 'AUTH_OAUTH_LINK_REFUSED',
        resourceType: 'User',
        resourceId: existing.id,
        outcome: 'DENIED',
        requestId: meta.requestId,
      });
      return { kind: 'error', reason: 'account_exists' };
    }

    try {
      const name = identity.name?.trim() ?? '';
      const displayName = name.length > 0 ? name : (email.split('@')[0] ?? 'TraceGH user');
      const user = await this.prisma.user.create({
        data: {
          email,
          passwordHash: null,
          displayName: displayName.slice(0, 80),
          verifiedAt: new Date(),
          oauthIdentities: { create: { provider: GOOGLE_PROVIDER, subject: identity.subject } },
        },
        select: { id: true },
      });
      await this.record('AUTH_OAUTH_REGISTER', 'SUCCESS', meta, user.id);
      return { kind: 'success', userId: user.id };
    } catch {
      await this.record('AUTH_OAUTH_REGISTER', 'FAILURE', meta);
      return { kind: 'error', reason: 'oauth_failed' };
    }
  }

  private record(
    action: string,
    outcome: 'SUCCESS' | 'FAILURE' | 'DENIED',
    meta: RequestMeta,
    userId?: string,
  ): Promise<void> {
    return this.audit.record({
      action,
      resourceType: 'User',
      outcome,
      requestId: meta.requestId,
      actorId: userId ?? null,
      resourceId: userId ?? null,
    });
  }
}
