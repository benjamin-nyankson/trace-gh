import { Inject, Injectable } from '@nestjs/common';
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from 'jose';
import { APP_CONFIG, type AppConfig, googleOAuthConfigured } from '../../config/env.js';

export const GOOGLE_OAUTH_CLIENT = Symbol('GOOGLE_OAUTH_CLIENT');

export interface GoogleIdentity {
  subject: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

/** Boundary to Google's OAuth 2.0 / OpenID Connect endpoints (mocked in tests). */
export interface GoogleOAuthClient {
  isConfigured(): boolean;
  authorizationUrl(params: { state: string; nonce: string; codeChallenge: string }): string;
  /** Exchanges the code (with the PKCE verifier) and returns a verified identity. */
  exchangeAndVerify(params: {
    code: string;
    codeVerifier: string;
    nonce: string;
  }): Promise<GoogleIdentity>;
}

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/** Verifies a Google ID token's signature, issuer, audience, expiry and nonce. */
export async function verifyGoogleIdToken(
  idToken: string,
  options: { keys: JWTVerifyGetKey; clientId: string; nonce: string },
): Promise<GoogleIdentity> {
  const { payload } = await jwtVerify(idToken, options.keys, {
    issuer: ISSUERS,
    audience: options.clientId,
    algorithms: ['RS256'],
  });
  if (payload['nonce'] !== options.nonce) {
    throw new Error('ID token nonce mismatch');
  }
  const email = payload['email'];
  if (typeof payload.sub !== 'string' || typeof email !== 'string') {
    throw new Error('ID token missing subject or email');
  }
  const name = payload['name'];
  return {
    subject: payload.sub,
    email,
    emailVerified: payload['email_verified'] === true,
    ...(typeof name === 'string' ? { name } : {}),
  };
}

@Injectable()
export class GoogleOAuthHttpClient implements GoogleOAuthClient {
  private keys: JWTVerifyGetKey | undefined;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return googleOAuthConfigured(this.config);
  }

  authorizationUrl(params: { state: string; nonce: string; codeChallenge: string }): string {
    const url = new URL(AUTH_ENDPOINT);
    url.search = new URLSearchParams({
      client_id: this.required(this.config.GOOGLE_CLIENT_ID),
      redirect_uri: this.required(this.config.GOOGLE_CALLBACK_URL),
      response_type: 'code',
      scope: 'openid email profile',
      state: params.state,
      nonce: params.nonce,
      code_challenge: params.codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return url.toString();
  }

  async exchangeAndVerify(params: {
    code: string;
    codeVerifier: string;
    nonce: string;
  }): Promise<GoogleIdentity> {
    const clientId = this.required(this.config.GOOGLE_CLIENT_ID);
    const response = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: params.code,
        client_id: clientId,
        client_secret: this.required(this.config.GOOGLE_CLIENT_SECRET),
        redirect_uri: this.required(this.config.GOOGLE_CALLBACK_URL),
        grant_type: 'authorization_code',
        code_verifier: params.codeVerifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Token exchange failed with HTTP ${String(response.status)}`);
    }
    const body = (await response.json()) as { id_token?: unknown };
    if (typeof body.id_token !== 'string') {
      throw new Error('Token response missing id_token');
    }
    this.keys ??= createRemoteJWKSet(new URL(JWKS_URL));
    return verifyGoogleIdToken(body.id_token, { keys: this.keys, clientId, nonce: params.nonce });
  }

  private required(value: string | undefined): string {
    if (!value) {
      throw new Error('Google OAuth is not configured');
    }
    return value;
  }
}
