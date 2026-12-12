import { createHash } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { GoogleIdentity, GoogleOAuthClient } from '../src/auth/google/google-oauth.client.js';
import { TEST_APP_ORIGIN } from './create-test-app.js';
import {
  integrationApp,
  PASSWORD,
  prismaOf,
  setCookies,
  TestClient,
  uniqueEmail,
} from './integration/test-client.js';

/** Mocked Google: records what the service sent and returns a configurable identity. */
class FakeGoogle implements GoogleOAuthClient {
  identity: GoogleIdentity = { subject: 'sub-0', email: 'x@example.test', emailVerified: true };
  lastAuthorization: { state: string; nonce: string; codeChallenge: string } | undefined;
  lastExchange: { code: string; codeVerifier: string; nonce: string } | undefined;

  isConfigured(): boolean {
    return true;
  }

  authorizationUrl(params: { state: string; nonce: string; codeChallenge: string }): string {
    this.lastAuthorization = params;
    const url = new URL('https://accounts.google.test/o/oauth2/v2/auth');
    url.searchParams.set('state', params.state);
    url.searchParams.set('nonce', params.nonce);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    return url.toString();
  }

  exchangeAndVerify(params: {
    code: string;
    codeVerifier: string;
    nonce: string;
  }): Promise<GoogleIdentity> {
    this.lastExchange = params;
    if (params.code !== 'good-code' || params.nonce !== this.lastAuthorization?.nonce) {
      return Promise.reject(new Error('invalid_grant'));
    }
    return Promise.resolve(this.identity);
  }
}

describe('Google OAuth with a mocked provider (integration)', () => {
  let app: NestExpressApplication;
  const google = new FakeGoogle();
  let subjectCounter = 0;

  beforeAll(async () => {
    app = await integrationApp({}, google);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    subjectCounter += 1;
    google.identity = {
      subject: `google-sub-${String(Date.now())}-${String(subjectCounter)}`,
      email: uniqueEmail('google'),
      emailVerified: true,
      name: 'Kofi Boateng',
    };
  });

  async function startFlow(client: TestClient): Promise<string> {
    const res = await client.get('/v1/auth/google');
    expect(res.status).toBe(302);
    const oauthCookie = setCookies(res).find((c) => c.startsWith('tgh_oauth='));
    expect(oauthCookie).toMatch(/HttpOnly/);
    expect(oauthCookie).toMatch(/SameSite=Lax/);
    return new URL(String(res.headers['location'])).searchParams.get('state') ?? '';
  }

  function redirectOf(res: { headers: Record<string, unknown> }): URL {
    return new URL(String(res.headers['location']));
  }

  it('uses state, nonce and a PKCE S256 challenge bound to the verifier', async () => {
    const client = await TestClient.create(app);
    const state = await startFlow(client);
    expect(state.length).toBeGreaterThanOrEqual(32);

    const res = await client.get(`/v1/auth/google/callback?code=good-code&state=${state}`);
    expect(res.status).toBe(302);
    const verifier = google.lastExchange?.codeVerifier ?? '';
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(
      google.lastAuthorization?.codeChallenge,
    );
    expect(google.lastExchange?.nonce).toBe(google.lastAuthorization?.nonce);
  });

  it('creates a verified OAuth-only account on first sign-in and reuses it afterwards', async () => {
    const client = await TestClient.create(app);
    const state = await startFlow(client);
    const res = await client.get(`/v1/auth/google/callback?code=good-code&state=${state}`);

    const target = redirectOf(res);
    expect(target.origin).toBe(TEST_APP_ORIGIN);
    expect(target.searchParams.get('auth')).toBe('success');
    expect(setCookies(res).some((c) => c.startsWith('tgh_at='))).toBe(true);
    expect(setCookies(res).some((c) => c.startsWith('tgh_oauth=;'))).toBe(true);

    const me = await client.get('/v1/me');
    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({
      email: google.identity.email,
      displayName: 'Kofi Boateng',
      hasPassword: false,
      linkedProviders: ['google'],
    });
    expect(me.body.data.verifiedAt).not.toBeNull();

    const again = await TestClient.create(app);
    const state2 = await startFlow(again);
    await again.get(`/v1/auth/google/callback?code=good-code&state=${state2}`);
    expect((await again.get('/v1/me')).body.data.id).toBe(me.body.data.id);
  });

  it('rejects a state that does not match the OAuth cookie', async () => {
    const client = await TestClient.create(app);
    await startFlow(client);
    const res = await client.get('/v1/auth/google/callback?code=good-code&state=forged-state');
    expect(redirectOf(res).searchParams.get('reason')).toBe('oauth_state_invalid');
    expect(setCookies(res).some((c) => c.startsWith('tgh_at=') && !c.startsWith('tgh_at=;'))).toBe(
      false,
    );
  });

  it('rejects a callback without the OAuth transaction cookie (cross-browser replay)', async () => {
    const victim = await TestClient.create(app);
    const state = await startFlow(victim);
    const attacker = await TestClient.create(app);
    const res = await attacker.get(`/v1/auth/google/callback?code=good-code&state=${state}`);
    expect(redirectOf(res).searchParams.get('reason')).toBe('oauth_state_invalid');
  });

  it('reports a provider error and a failed code exchange', async () => {
    const client = await TestClient.create(app);
    await startFlow(client);
    const denied = await client.get('/v1/auth/google/callback?error=access_denied');
    expect(redirectOf(denied).searchParams.get('reason')).toBe('oauth_denied');

    const state = await startFlow(client);
    const failed = await client.get(`/v1/auth/google/callback?code=bad-code&state=${state}`);
    expect(redirectOf(failed).searchParams.get('reason')).toBe('oauth_failed');
  });

  it('refuses unverified Google emails', async () => {
    google.identity = { ...google.identity, emailVerified: false };
    const client = await TestClient.create(app);
    const state = await startFlow(client);
    const res = await client.get(`/v1/auth/google/callback?code=good-code&state=${state}`);
    expect(redirectOf(res).searchParams.get('reason')).toBe('email_unverified');
  });

  it('never silently links a Google identity to an existing account by email', async () => {
    const owner = await TestClient.create(app);
    const { id, email } = await owner.register();
    google.identity = { ...google.identity, email: email.toUpperCase() };

    const client = await TestClient.create(app);
    const state = await startFlow(client);
    const res = await client.get(`/v1/auth/google/callback?code=good-code&state=${state}`);
    expect(redirectOf(res).searchParams.get('reason')).toBe('account_exists');
    expect(await prismaOf(app).oAuthIdentity.count({ where: { userId: id } })).toBe(0);
    expect((await client.get('/v1/me')).status).toBe(401);
  });

  it('lets an OAuth-only account export with a recent sign-in, but not a stale one', async () => {
    const client = await TestClient.create(app);
    const state = await startFlow(client);
    await client.get(`/v1/auth/google/callback?code=good-code&state=${state}`);

    expect((await client.post('/v1/me/export', {})).status).toBe(200);

    const me = await client.get('/v1/me');
    await prismaOf(app).refreshSession.updateMany({
      where: { userId: me.body.data.id },
      data: { createdAt: new Date(Date.now() - 60 * 60_000) },
    });
    const stale = await client.post('/v1/me/export', { password: PASSWORD });
    expect(stale.status).toBe(403);
    expect(stale.body.code).toBe('REAUTHENTICATION_REQUIRED');
  });
});
