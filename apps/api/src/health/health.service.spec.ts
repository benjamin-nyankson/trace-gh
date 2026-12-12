import { describe, expect, it } from 'vitest';
import type { DependencyState } from '@tracegh/types';
import type { DatabaseHealth } from '../database/database-health.js';
import { HealthService } from './health.service.js';

const probe = (state: DependencyState): DatabaseHealth => ({
  check: () => Promise.resolve(state),
});

describe('HealthService', () => {
  it('reports liveness without touching dependencies', () => {
    const service = new HealthService({
      check: () => Promise.reject(new Error('must not be called')),
    });
    expect(service.liveness()).toEqual({ status: 'ok' });
  });

  it('is ready when the database is up', async () => {
    await expect(new HealthService(probe('up')).readiness()).resolves.toEqual({
      status: 'ready',
      checks: { database: 'up' },
    });
  });

  it('is not ready when the database is down', async () => {
    await expect(new HealthService(probe('down')).readiness()).resolves.toEqual({
      status: 'not_ready',
      checks: { database: 'down' },
    });
  });
});
