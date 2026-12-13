import { Inject, Injectable } from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { deriveKey } from '../common/crypto.js';

const ISSUER = 'tracegh-api';
const ACCESS_AUDIENCE = 'tracegh-access';
const OAUTH_AUDIENCE = 'tracegh-oauth-state';

export interface AccessClaims {
  userId: string;
  familyId: string;
}

export interface OAuthStateClaims {
  state: string;
  nonce: string;
  codeVerifier: string;
}

/** Short-lived HS256 JWTs. Access and OAuth-state tokens use independent derived keys. */
@Injectable()
export class TokenService {
  private readonly accessKey: Uint8Array;
  private readonly oauthKey: Uint8Array;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.accessKey = deriveKey(config.JWT_SECRET, 'access-token');
    this.oauthKey = deriveKey(config.JWT_SECRET, 'oauth-state');
  }

  async signAccess(claims: AccessClaims): Promise<{ token: string; expiresAt: Date }> {
    const expiresAt = new Date(Date.now() + this.config.ACCESS_TOKEN_TTL_MINUTES * 60_000);
    const token = await new SignJWT({ sid: claims.familyId })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(claims.userId)
      .setIssuer(ISSUER)
      .setAudience(ACCESS_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
      .sign(this.accessKey);
    return { token, expiresAt };
  }

  /** Like verifyAccess, plus the token's expiry (long-lived sockets must re-check it). */
  async verifyAccessWithExpiry(
    token: string,
  ): Promise<(AccessClaims & { expiresAt: Date }) | null> {
    try {
      const { payload } = await jwtVerify(token, this.accessKey, {
        issuer: ISSUER,
        audience: ACCESS_AUDIENCE,
        algorithms: ['HS256'],
      });
      const sid = payload['sid'];
      if (typeof payload.sub !== 'string' || typeof sid !== 'string' || payload.exp === undefined) {
        return null;
      }
      return { userId: payload.sub, familyId: sid, expiresAt: new Date(payload.exp * 1000) };
    } catch {
      return null;
    }
  }

  async verifyAccess(token: string): Promise<AccessClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.accessKey, {
        issuer: ISSUER,
        audience: ACCESS_AUDIENCE,
        algorithms: ['HS256'],
      });
      const sid = payload['sid'];
      if (typeof payload.sub !== 'string' || typeof sid !== 'string') {
        return null;
      }
      return { userId: payload.sub, familyId: sid };
    } catch {
      return null;
    }
  }

  async signOAuthState(claims: OAuthStateClaims, ttlMinutes: number): Promise<string> {
    return new SignJWT({ ...claims })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer(ISSUER)
      .setAudience(OAUTH_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${String(ttlMinutes)}m`)
      .sign(this.oauthKey);
  }

  async verifyOAuthState(token: string): Promise<OAuthStateClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.oauthKey, {
        issuer: ISSUER,
        audience: OAUTH_AUDIENCE,
        algorithms: ['HS256'],
      });
      const { state, nonce, codeVerifier } = payload as Record<string, unknown>;
      if (
        typeof state !== 'string' ||
        typeof nonce !== 'string' ||
        typeof codeVerifier !== 'string'
      ) {
        return null;
      }
      return { state, nonce, codeVerifier };
    } catch {
      return null;
    }
  }
}
