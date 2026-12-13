import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { JobStatusService } from '../common/job-status.service.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { DevicesService } from './devices.service.js';
import { SharingGateway } from './sharing.gateway.js';
import { SharingLifecycleService } from './sharing-lifecycle.service.js';

export interface CleanupResult {
  expiredSessions: number;
  purgedPoints: number;
  abandonedDevices: number;
  disconnectedSockets: number;
}

/**
 * Scheduled sweep (in-process timer; single API instance, no Redis). Expiry is also
 * enforced on every access, so a missed sweep never extends anyone's access.
 */
@Injectable()
export class SharingCleanupService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SharingCleanupService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly lifecycle: SharingLifecycleService,
    private readonly devices: DevicesService,
    private readonly gateway: SharingGateway,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly jobs: JobStatusService,
  ) {}

  onApplicationBootstrap(): void {
    const seconds = this.config.SHARING_CLEANUP_INTERVAL_SECONDS;
    if (seconds > 0) {
      this.timer = setInterval(() => {
        void this.runOnce();
      }, seconds * 1000);
      this.timer.unref();
    }
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async runOnce(now = new Date()): Promise<CleanupResult | null> {
    if (this.running) {
      return null;
    }
    this.running = true;
    try {
      const requestId = `cleanup-${randomUUID()}`;
      const result: CleanupResult = {
        expiredSessions: await this.lifecycle.expireDue(requestId, now),
        purgedPoints: await this.lifecycle.purgeLocations(now),
        abandonedDevices: await this.devices.purgeAbandoned(now),
        disconnectedSockets: await this.gateway.disconnectStale(),
      };
      this.jobs.markCleanup(now);
      return result;
    } catch (error: unknown) {
      const name = error instanceof Error ? error.name : 'UNKNOWN';
      this.logger.warn(`Sharing cleanup failed (${name})`);
      return null;
    } finally {
      this.running = false;
    }
  }
}
