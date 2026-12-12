import { Inject, Injectable } from '@nestjs/common';
import type { HealthStatusDto, ReadinessStatusDto } from '@tracegh/types';
import { DATABASE_HEALTH, type DatabaseHealth } from '../database/database-health.js';

@Injectable()
export class HealthService {
  constructor(@Inject(DATABASE_HEALTH) private readonly database: DatabaseHealth) {}

  liveness(): HealthStatusDto {
    return { status: 'ok' };
  }

  async readiness(): Promise<ReadinessStatusDto> {
    const database = await this.database.check();
    return {
      status: database === 'up' ? 'ready' : 'not_ready',
      checks: { database },
    };
  }
}
