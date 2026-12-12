import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { verifyGoogleIdToken } from './google-oauth.client.js';

const CLIENT_ID = 'synthetic-client-id.apps.googleusercontent.com';

describe('verifyGoogleIdToken (mocked Google keys)', () => {
  let sign: (
    claims: Record<string, unknown>,
    options?: { iss?: string; aud?: string; exp?: string },
  ) => Promise<string>;
  let keys: ReturnType<typeof createLocalJWKSet>;

  beforeAll(async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' };
    keys = createLocalJWKSet({ keys: [jwk] });
    sign = (claims, options = {}) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
        .setIssuer(options.iss ?? 'https://accounts.google.com')
        .setAudience(options.aud ?? CLIENT_ID)
        .setSubject('google-subject-123')
        .setIssuedAt()
        .setExpirationTime(options.exp ?? '5m')
        .sign(privateKey);
  });

  const valid = { nonce: 'nonce-1', email: 'ama@example.test', email_verified: true, name: 'Ama' };

  it('returns the verified identity', async () => {
    await expect(
      verifyGoogleIdToken(await sign(valid), { keys, clientId: CLIENT_ID, nonce: 'nonce-1' }),
    ).resolves.toEqual({
      subject: 'google-subject-123',
      email: 'ama@example.test',
      emailVerified: true,
      name: 'Ama',
    });
  });

  it('reports unverified emails', async () => {
    const identity = await verifyGoogleIdToken(await sign({ ...valid, email_verified: false }), {
      keys,
      clientId: CLIENT_ID,
      nonce: 'nonce-1',
    });
    expect(identity.emailVerified).toBe(false);
  });

  it.each([
    ['wrong nonce', valid, {}, 'other-nonce'],
    ['wrong audience', valid, { aud: 'someone-else' }, 'nonce-1'],
    ['wrong issuer', valid, { iss: 'https://evil.example' }, 'nonce-1'],
    ['expired', valid, { exp: '-1m' }, 'nonce-1'],
  ] as const)('rejects %s', async (_label, claims, options, nonce) => {
    await expect(
      verifyGoogleIdToken(await sign({ ...claims }, options), { keys, clientId: CLIENT_ID, nonce }),
    ).rejects.toThrow();
  });
});
