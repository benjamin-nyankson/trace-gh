import { describe, expect, it } from 'vitest';
import { testConfig } from '../../test/create-test-app.js';
import { CsrfService } from './csrf.service.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

describe('PasswordService', () => {
  const passwords = new PasswordService();

  it('hashes with Argon2id and verifies', async () => {
    const hash = await passwords.hash('correct horse battery staple');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(passwords.verify(hash, 'correct horse battery staple')).resolves.toBe(true);
    await expect(passwords.verify(hash, 'wrong password!!')).resolves.toBe(false);
  });

  it('treats malformed hashes as a failed verification', async () => {
    await expect(passwords.verify('not-a-hash', 'anything')).resolves.toBe(false);
  });

  it('always rejects the dummy verification', async () => {
    await expect(passwords.verifyDummy('anything')).resolves.toBe(false);
  });
});

describe('CsrfService', () => {
  const csrf = new CsrfService(testConfig());

  it('accepts a matching signed token', () => {
    const token = csrf.issue();
    expect(csrf.isValid(token, token)).toBe(true);
  });

  it('rejects missing, mismatched, unsigned and foreign-key tokens', () => {
    const token = csrf.issue();
    expect(csrf.isValid(undefined, token)).toBe(false);
    expect(csrf.isValid(token, undefined)).toBe(false);
    expect(csrf.isValid(token, csrf.issue())).toBe(false);
    expect(csrf.isValid('forged.value', 'forged.value')).toBe(false);
    expect(csrf.isValid('a.b.c', 'a.b.c')).toBe(false);

    const other = new CsrfService(
      testConfig({ JWT_SECRET: 'a-completely-different-jwt-secret-value-1234' }),
    );
    const foreign = other.issue();
    expect(csrf.isValid(foreign, foreign)).toBe(false);
  });
});

describe('TokenService', () => {
  const tokens = new TokenService(testConfig());

  it('round-trips access claims', async () => {
    const { token, expiresAt } = await tokens.signAccess({ userId: 'u-1', familyId: 'f-1' });
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
    await expect(tokens.verifyAccess(token)).resolves.toEqual({ userId: 'u-1', familyId: 'f-1' });
  });

  it('rejects tampered tokens and tokens from another key', async () => {
    const { token } = await tokens.signAccess({ userId: 'u-1', familyId: 'f-1' });
    await expect(tokens.verifyAccess(`${token}x`)).resolves.toBeNull();
    const other = new TokenService(
      testConfig({ JWT_SECRET: 'a-completely-different-jwt-secret-value-1234' }),
    );
    await expect(other.verifyAccess(token)).resolves.toBeNull();
  });

  it('does not accept an OAuth state token as an access token (separate keys/audiences)', async () => {
    const state = await tokens.signOAuthState({ state: 's', nonce: 'n', codeVerifier: 'v' }, 10);
    await expect(tokens.verifyAccess(state)).resolves.toBeNull();
    await expect(tokens.verifyOAuthState(state)).resolves.toEqual({
      state: 's',
      nonce: 'n',
      codeVerifier: 'v',
    });
  });
});
