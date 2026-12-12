import { Inject, Injectable, Logger } from '@nestjs/common';
import type { DependencyState } from '@tracegh/types';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import type { DatabaseHealth } from '../database/database-health.js';
import { PrismaService } from './prisma.service.js';

/** Readiness probe via Prisma. Errors are logged by name/code only (no connection details). */
@Injectable()
export class PrismaDatabaseHealth implements DatabaseHealth {
  private readonly logger = new Logger(PrismaDatabaseHealth.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async check(): Promise<DependencyState> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('timeout'));
      }, this.config.DATABASE_HEALTH_TIMEOUT_MS);
    });
    try {
      await Promise.race([this.prisma.$queryRaw`SELECT 1`, timeout]);
      return 'up';
    } catch (error: unknown) {
      this.logger.warn(`Database readiness check failed (${describeError(error)})`);
      return 'down';
    } finally {
      clearTimeout(timer);
    }
  }
}

function describeError(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String(error.code);
  }
  return error instanceof Error ? error.name : 'UNKNOWN';
}
