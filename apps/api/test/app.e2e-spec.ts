import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp, TEST_APP_ORIGIN, testConfig } from './create-test-app.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('API foundation (e2e)', () => {
  let app: NestExpressApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  describe('GET /v1/health', () => {
    it('returns a minimal liveness envelope even when the database is down', async () => {
      app = await createTestApp({ database: 'down' });
      const res = await request(app.getHttpServer()).get('/v1/health').expect(200);
      expect(res.body).toEqual({ data: { status: 'ok' } });
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['x-request-id']).toMatch(UUID);
    });

    it('is only served under the /v1 prefix', async () => {
      app = await createTestApp({ database: 'up' });
      await request(app.getHttpServer()).get('/health').expect(404);
    });
  });

  describe('GET /v1/ready', () => {
    it('returns 200 when the database is up', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer()).get('/v1/ready').expect(200);
      expect(res.body).toEqual({ data: { status: 'ready', checks: { database: 'up' } } });
    });

    it('returns 503 with the error envelope when the database is down', async () => {
      app = await createTestApp({ database: 'down' });
      const res = await request(app.getHttpServer()).get('/v1/ready').expect(503);
      expect(res.body).toEqual({
        code: 'NOT_READY',
        message: 'Service dependencies are not ready',
        requestId: res.headers['x-request-id'],
        details: { checks: { database: 'down' } },
      });
    });

    it('reports down (not a crash) when the real probe cannot reach PostgreSQL', async () => {
      // No stub: uses the pg probe against an unreachable synthetic address.
      app = await createTestApp({ config: testConfig({ DATABASE_HEALTH_TIMEOUT_MS: '500' }) });
      const res = await request(app.getHttpServer()).get('/v1/ready').expect(503);
      expect(res.body.code).toBe('NOT_READY');
      expect(JSON.stringify(res.body)).not.toContain('synthetic-user');
    });
  });

  describe('error envelope', () => {
    it('returns NOT_FOUND for unknown routes', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer()).get('/v1/does-not-exist').expect(404);
      expect(res.body).toEqual({
        code: 'NOT_FOUND',
        message: 'Resource not found',
        requestId: res.headers['x-request-id'],
      });
    });

    it('rejects malformed JSON with the envelope', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer())
        .post('/v1/health')
        .set('Content-Type', 'application/json')
        .send('{"broken":')
        .expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(res.body.requestId).toMatch(UUID);
    });

    it('rejects oversized request bodies with 413', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer())
        .post('/v1/health')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify({ padding: 'x'.repeat(200 * 1024) }))
        .expect(413);
      expect(res.body).toMatchObject({
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body too large',
      });
    });
  });

  describe('request IDs', () => {
    it('reuses a safe client-supplied request ID', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer())
        .get('/v1/health')
        .set('X-Request-Id', 'client-req-0001')
        .expect(200);
      expect(res.headers['x-request-id']).toBe('client-req-0001');
    });

    it('replaces an unsafe client-supplied request ID', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer())
        .get('/v1/health')
        .set('X-Request-Id', 'bad id <script>')
        .expect(200);
      expect(res.headers['x-request-id']).toMatch(UUID);
    });
  });

  describe('security headers and CORS', () => {
    it('sets Helmet headers and hides the framework', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer()).get('/v1/health').expect(200);
      expect(res.headers['content-security-policy']).toContain("default-src 'self'");
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('allows the configured web origin with credentials', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer())
        .options('/v1/health')
        .set('Origin', TEST_APP_ORIGIN)
        .set('Access-Control-Request-Method', 'GET')
        .expect(204);
      expect(res.headers['access-control-allow-origin']).toBe(TEST_APP_ORIGIN);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('does not allow other origins', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer())
        .get('/v1/health')
        .set('Origin', 'https://evil.example')
        .expect(200);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('Swagger', () => {
    it('documents the health endpoints and error schema', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
      expect(Object.keys(res.body.paths)).toEqual(
        expect.arrayContaining(['/v1/health', '/v1/ready']),
      );
      expect(res.body.components.schemas).toHaveProperty('ErrorResponse');
      expect(res.body.paths['/v1/ready'].get.responses).toHaveProperty('503');
    });

    it('can be disabled', async () => {
      app = await createTestApp({
        config: testConfig({ SWAGGER_ENABLED: 'false' }),
        database: 'up',
      });
      await request(app.getHttpServer()).get('/docs-json').expect(404);
    });
  });

  describe('auth boundary (no database required)', () => {
    async function csrfPair(): Promise<{ cookie: string; token: string }> {
      if (!app) throw new Error('app not started');
      const res = await request(app.getHttpServer()).get('/v1/auth/csrf').expect(200);
      const setCookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
      const cookie = setCookie.find((c) => c.startsWith('tgh_csrf='));
      expect(cookie).toMatch(/SameSite=Strict/);
      expect(cookie).not.toMatch(/HttpOnly/);
      return { cookie: (cookie ?? '').split(';')[0] ?? '', token: res.body.data.csrfToken };
    }

    it('issues a CSRF token as cookie and body', async () => {
      app = await createTestApp({ database: 'up' });
      const { cookie, token } = await csrfPair();
      expect(cookie).toBe(`tgh_csrf=${token}`);
    });

    it('rejects mutations without a CSRF token', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: 'ama@example.test', password: 'whatever-password' })
        .expect(403);
      expect(res.body).toMatchObject({ code: 'CSRF_INVALID' });
    });

    it('rejects a header token that does not match the cookie', async () => {
      app = await createTestApp({ database: 'up' });
      const { cookie } = await csrfPair();
      const other = await csrfPair();
      await request(app.getHttpServer())
        .post('/v1/auth/logout')
        .set('Cookie', cookie)
        .set('x-csrf-token', other.token)
        .expect(403);
    });

    it('rejects a valid token sent from a foreign Origin', async () => {
      app = await createTestApp({ database: 'up' });
      const { cookie, token } = await csrfPair();
      const res = await request(app.getHttpServer())
        .post('/v1/auth/logout')
        .set('Origin', 'https://evil.example')
        .set('Cookie', cookie)
        .set('x-csrf-token', token)
        .expect(403);
      expect(res.body.code).toBe('CSRF_INVALID');
    });

    it('accepts a valid token from the allowed origin (logout without session is a no-op)', async () => {
      app = await createTestApp({ database: 'up' });
      const { cookie, token } = await csrfPair();
      await request(app.getHttpServer())
        .post('/v1/auth/logout')
        .set('Origin', TEST_APP_ORIGIN)
        .set('Cookie', cookie)
        .set('x-csrf-token', token)
        .expect(204);
    });

    it.each(['/v1/me', '/v1/me/sessions', '/v1/admin/audit'])(
      'requires authentication for %s',
      async (path) => {
        app = await createTestApp({ database: 'up' });
        const res = await request(app.getHttpServer()).get(path).expect(401);
        expect(res.body.code).toBe('UNAUTHENTICATED');
      },
    );

    it('rejects a forged access cookie', async () => {
      app = await createTestApp({ database: 'up' });
      await request(app.getHttpServer())
        .get('/v1/me')
        .set('Cookie', 'tgh_at=eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.')
        .expect(401);
    });

    it('reports Google sign-in as not configured when credentials are absent', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer()).get('/v1/auth/google').expect(503);
      expect(res.body.code).toBe('OAUTH_NOT_CONFIGURED');
    });

    it('documents auth endpoints and security schemes in Swagger', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
      expect(Object.keys(res.body.paths)).toEqual(
        expect.arrayContaining([
          '/v1/auth/register',
          '/v1/auth/login',
          '/v1/auth/refresh',
          '/v1/auth/logout',
          '/v1/auth/google',
          '/v1/auth/google/callback',
          '/v1/me',
          '/v1/me/export',
          '/v1/admin/audit',
        ]),
      );
      expect(res.body.components.securitySchemes).toHaveProperty('csrf');
      expect(res.body.components.securitySchemes).toHaveProperty('access-cookie');
      expect(res.body.components.schemas.RegisterDto.properties.email.example).toMatch(/\.test$/);
    });

    it('documents number lookup with fictional or masked examples and its error responses', async () => {
      app = await createTestApp({ database: 'up' });
      const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
      const { paths, components } = res.body;
      expect(Object.keys(paths)).toEqual(
        expect.arrayContaining(['/v1/numbers/lookup', '/v1/numbers/providers', '/v1/lookups']),
      );
      expect(paths['/v1/lookups']).toHaveProperty('get');
      expect(paths['/v1/lookups']).toHaveProperty('delete');

      const lookup = paths['/v1/numbers/lookup'].post;
      expect(Object.keys(lookup.responses)).toEqual(
        expect.arrayContaining(['200', '400', '401', '403', '429']),
      );
      expect(lookup.security).toEqual(expect.arrayContaining([{ csrf: [] }]));

      const schemas = components.schemas;
      expect(schemas.NumberLookupDto.properties.number.example).toBe('024 000 0000');
      const result = schemas.NumberLookupResult.properties;
      expect(result.maskedNumber.example).toMatch(/\*\*\*/);
      expect(result.currentProvider.example).toBeNull();
      expect(result.currentProviderStatus.enum).toEqual(['UNAVAILABLE']);
      // Every example number in the document is the fictional placeholder or masked.
      const numbers = JSON.stringify(res.body).match(/\+233\d{9}|0[2-5]\d{8}/g) ?? [];
      expect(new Set(numbers)).toEqual(new Set(['+233240000000']));
    });
  });
});
