import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { DependencyState } from '@tracegh/types';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import {
  GOOGLE_OAUTH_CLIENT,
  type GoogleOAuthClient,
} from '../src/auth/google/google-oauth.client.js';
import { type AppConfig, parseConfig } from '../src/config/env.js';
import { DATABASE_HEALTH, type DatabaseHealth } from '../src/database/database-health.js';

export const TEST_APP_ORIGIN = 'http://localhost:3000';

/** Synthetic, test-only secrets (never used outside automated tests). */
export const TEST_SECRETS = {
  JWT_SECRET: 'test-only-jwt-secret-0123456789abcdefghijklmnop',
  REFRESH_SECRET: 'test-only-refresh-secret-0123456789abcdefghijk',
} as const;

export function testConfig(overrides: Record<string, string> = {}): AppConfig {
  return parseConfig({
    NODE_ENV: 'test',
    APP_ORIGIN: TEST_APP_ORIGIN,
    DATABASE_URL: 'postgresql://synthetic-user@127.0.0.1:1/unused',
    AUTH_RATE_LIMIT_PER_MINUTE: '1000',
    ...TEST_SECRETS,
    ...overrides,
  });
}

/** Boots the real application wiring; optionally replaces the database probe or Google client. */
export async function createTestApp(
  options: {
    config?: AppConfig;
    database?: DependencyState | DatabaseHealth;
    google?: GoogleOAuthClient;
  } = {},
): Promise<NestExpressApplication> {
  const config = options.config ?? testConfig();
  let builder = Test.createTestingModule({ imports: [AppModule.forRoot(config)] });

  const { database, google } = options;
  if (database !== undefined) {
    const stub: DatabaseHealth =
      typeof database === 'string' ? { check: () => Promise.resolve(database) } : database;
    builder = builder.overrideProvider(DATABASE_HEALTH).useValue(stub);
  }
  if (google) {
    builder = builder.overrideProvider(GOOGLE_OAUTH_CLIENT).useValue(google);
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app, config);
  await app.init();
  return app;
}
