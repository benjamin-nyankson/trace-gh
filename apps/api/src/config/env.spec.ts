import { describe, expect, it } from 'vitest';
import { cookiesAreSecure, googleOAuthConfigured, parseConfig, swaggerIsEnabled } from './env.js';

const validEnv = {
  APP_ORIGIN: 'http://localhost:3000',
  DATABASE_URL: 'postgresql://synthetic-user@localhost:5432/tracegh',
  JWT_SECRET: 'test-only-jwt-secret-0123456789abcdefghijklmnop',
  REFRESH_SECRET: 'test-only-refresh-secret-0123456789abcdefghijk',
};

describe('parseConfig', () => {
  it('applies documented defaults', () => {
    const config = parseConfig(validEnv);
    expect(config).toMatchObject({
      NODE_ENV: 'development',
      HOST: '0.0.0.0',
      PORT: 4000,
      APP_ORIGIN: 'http://localhost:3000',
      DATABASE_HEALTH_TIMEOUT_MS: 2000,
      DATABASE_CONNECT_TIMEOUT_MS: 10_000,
    });
  });

  it('normalises a trailing slash on origins', () => {
    expect(parseConfig({ ...validEnv, APP_ORIGIN: 'http://localhost:3000/' }).APP_ORIGIN).toBe(
      'http://localhost:3000',
    );
  });

  it('rejects origins that include a path', () => {
    expect(() => parseConfig({ ...validEnv, APP_ORIGIN: 'http://localhost:3000/app' })).toThrow(
      /APP_ORIGIN/,
    );
  });

  it('requires a postgres connection URL', () => {
    expect(() => parseConfig({ ...validEnv, DATABASE_URL: 'mysql://x@localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
    expect(() => parseConfig({ APP_ORIGIN: validEnv.APP_ORIGIN })).toThrow(/DATABASE_URL/);
  });

  it('never echoes secret values in validation errors', () => {
    const secret = 'postgresql-but-not-a-url-super-secret-value';
    let message = '';
    try {
      parseConfig({ ...validEnv, DATABASE_URL: secret });
    } catch (error: unknown) {
      message = error instanceof Error ? error.message : '';
    }
    expect(message).toContain('DATABASE_URL');
    expect(message).not.toContain(secret);
  });

  it('parses SWAGGER_ENABLED strictly', () => {
    expect(parseConfig({ ...validEnv, SWAGGER_ENABLED: 'false' }).SWAGGER_ENABLED).toBe(false);
    expect(() => parseConfig({ ...validEnv, SWAGGER_ENABLED: 'yes' })).toThrow(/SWAGGER_ENABLED/);
  });

  it('turns the API docs off by default in production only', () => {
    expect(swaggerIsEnabled(parseConfig(validEnv))).toBe(true);
    const prod = { ...validEnv, NODE_ENV: 'production', APP_ORIGIN: 'https://app.example.test' };
    expect(swaggerIsEnabled(parseConfig(prod))).toBe(false);
    expect(swaggerIsEnabled(parseConfig({ ...prod, SWAGGER_ENABLED: 'true' }))).toBe(true);
  });

  it('requires https origins and callback in production', () => {
    expect(() =>
      parseConfig({ ...validEnv, NODE_ENV: 'production', APP_ORIGIN: 'http://app.example.test' }),
    ).toThrow(/APP_ORIGIN: Must use https/);
    // The local Docker release: plain http only on this machine.
    expect(parseConfig({ ...validEnv, NODE_ENV: 'production' }).APP_ORIGIN).toBe(
      'http://localhost:3000',
    );
    expect(() =>
      parseConfig({
        ...validEnv,
        NODE_ENV: 'production',
        APP_ORIGIN: 'http://localhost.evil.test',
      }),
    ).toThrow(/APP_ORIGIN: Must use https/);
    expect(() =>
      parseConfig({
        ...validEnv,
        NODE_ENV: 'production',
        APP_ORIGIN: 'https://app.example.test',
        API_ORIGIN: 'http://api.example.test',
      }),
    ).toThrow(/API_ORIGIN: Must use https/);
    expect(
      parseConfig({ ...validEnv, NODE_ENV: 'production', APP_ORIGIN: 'https://app.example.test' })
        .APP_ORIGIN,
    ).toBe('https://app.example.test');
  });

  it('requires long, distinct auth secrets', () => {
    expect(() => parseConfig({ ...validEnv, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
    expect(() => parseConfig({ ...validEnv, REFRESH_SECRET: validEnv.JWT_SECRET })).toThrow(
      /REFRESH_SECRET: Must differ/,
    );
    expect(() => parseConfig({ ...validEnv, NUMBER_HMAC_KEY: validEnv.JWT_SECRET })).toThrow(
      /NUMBER_HMAC_KEY/,
    );
  });

  it('treats empty Google variables as unconfigured and requires all three together', () => {
    const empty = parseConfig({
      ...validEnv,
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
      GOOGLE_CALLBACK_URL: '',
    });
    expect(googleOAuthConfigured(empty)).toBe(false);
    expect(() => parseConfig({ ...validEnv, GOOGLE_CLIENT_ID: 'id-only' })).toThrow(
      /must be set together/,
    );
    const full = parseConfig({
      ...validEnv,
      GOOGLE_CLIENT_ID: 'synthetic-id',
      GOOGLE_CLIENT_SECRET: 'synthetic-client-secret',
      GOOGLE_CALLBACK_URL: 'http://localhost:4000/v1/auth/google/callback',
    });
    expect(googleOAuthConfigured(full)).toBe(true);
  });

  it('defaults cookies to secure only in production and forbids insecure production cookies', () => {
    expect(cookiesAreSecure(parseConfig(validEnv))).toBe(false);
    expect(
      cookiesAreSecure(
        parseConfig({
          ...validEnv,
          NODE_ENV: 'production',
          APP_ORIGIN: 'https://app.example.test',
        }),
      ),
    ).toBe(true);
    expect(() =>
      parseConfig({
        ...validEnv,
        NODE_ENV: 'production',
        APP_ORIGIN: 'https://app.example.test',
        COOKIE_SECURE: 'false',
      }),
    ).toThrow(/COOKIE_SECURE/);
  });
});
