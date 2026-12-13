import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';
import { inject } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestApp, TEST_APP_ORIGIN, testConfig } from '../create-test-app.js';
import type { GoogleOAuthClient } from '../../src/auth/google/google-oauth.client.js';

export const PASSWORD = 'correct horse battery staple';

export function integrationApp(
  overrides: Record<string, string> = {},
  google?: GoogleOAuthClient,
): Promise<NestExpressApplication> {
  return createTestApp({
    config: testConfig({ DATABASE_URL: inject('databaseUrl'), ...overrides }),
    ...(google ? { google } : {}),
  });
}

export function prismaOf(app: NestExpressApplication): PrismaService {
  return app.get(PrismaService);
}

let counter = 0;
export function uniqueEmail(prefix = 'user'): string {
  counter += 1;
  return `${prefix}.${String(Date.now())}.${String(counter)}@example.test`;
}

function cookieValue(setCookie: string[], name: string): string | undefined {
  const entry = setCookie.find((c) => c.startsWith(`${name}=`));
  const value = entry?.split(';')[0]?.slice(name.length + 1);
  return value === '' ? undefined : value;
}

/**
 * Browser-like client: keeps cookies (supertest agent), sends the allowed Origin and
 * echoes the current CSRF cookie in the x-csrf-token header on mutations.
 */
export class TestClient {
  readonly agent: TestAgent;
  csrf = '';
  lastRefreshToken: string | undefined;
  lastAccessToken: string | undefined;

  constructor(app: NestExpressApplication) {
    this.agent = request.agent(app.getHttpServer());
  }

  static async create(app: NestExpressApplication): Promise<TestClient> {
    const client = new TestClient(app);
    await client.get('/v1/auth/csrf');
    return client;
  }

  get(path: string): Promise<request.Response> {
    return this.capture(this.agent.get(path).set('Origin', TEST_APP_ORIGIN));
  }

  post(
    path: string,
    body?: object,
    headers: Record<string, string> = {},
  ): Promise<request.Response> {
    return this.capture(
      this.withCsrf(this.agent.post(path))
        .set(headers)
        .send(body ?? {}),
    );
  }

  patch(path: string, body?: object): Promise<request.Response> {
    return this.capture(this.withCsrf(this.agent.patch(path)).send(body ?? {}));
  }

  delete(path: string, body?: object): Promise<request.Response> {
    return this.capture(this.withCsrf(this.agent.delete(path)).send(body ?? {}));
  }

  async register(
    email = uniqueEmail(),
    displayName = 'Test User',
  ): Promise<{ id: string; email: string }> {
    const res = await this.post('/v1/auth/register', { email, password: PASSWORD, displayName });
    if (res.status !== 201) {
      throw new Error(`register failed: ${String(res.status)} ${JSON.stringify(res.body)}`);
    }
    return { id: res.body.data.id, email };
  }

  private withCsrf(req: request.Test): request.Test {
    return req.set('Origin', TEST_APP_ORIGIN).set('x-csrf-token', this.csrf);
  }

  private async capture(req: request.Test): Promise<request.Response> {
    const res = await req;
    const setCookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    this.csrf = cookieValue(setCookie, 'tgh_csrf') ?? this.csrf;
    this.lastRefreshToken = cookieValue(setCookie, 'tgh_rt') ?? this.lastRefreshToken;
    this.lastAccessToken = cookieValue(setCookie, 'tgh_at') ?? this.lastAccessToken;
    return res;
  }
}

export function setCookies(res: request.Response): string[] {
  return ([] as string[]).concat(res.headers['set-cookie'] ?? []);
}
