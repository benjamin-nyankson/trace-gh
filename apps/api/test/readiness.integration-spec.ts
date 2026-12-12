import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { integrationApp, prismaOf } from './integration/test-client.js';

describe('readiness and migrations against a real PostgreSQL instance (integration)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await integrationApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports the database as up', async () => {
    const res = await request(app.getHttpServer()).get('/v1/ready').expect(200);
    expect(res.body).toEqual({ data: { status: 'ready', checks: { database: 'up' } } });
  });

  it('applied every migration to the clean database', async () => {
    const rows = await prismaOf(app).$queryRaw<{ migration_name: string; finished: boolean }[]>`
      SELECT migration_name, finished_at IS NOT NULL AS finished FROM _prisma_migrations`;
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.finished)).toBe(true);
  });
});
