import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { JobStatusService } from '../common/job-status.service.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { LookupHistoryService } from '../numbers/lookup-history.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ReportsService } from './reports.service.js';

export interface ReportsCleanupResult {
  purgedReportTexts: number;
  purgedNotifications: number;
  purgedUsageDays: number;
}

/**
 * Retention sweep (in-process timer). Not-approved report text is also hidden on read once
 * 30 days have passed, and notifications older than 30 days are never listed, so a missed
 * sweep never shows expired data.
 */
@Injectable()
export class ReportsCleanupService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ReportsCleanupService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly reports: ReportsService,
    private readonly history: LookupHistoryService,
    private readonly notifications: NotificationsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly jobs: JobStatusService,
  ) {}

  onApplicationBootstrap(): void {
    const seconds = this.config.REPORTS_CLEANUP_INTERVAL_SECONDS;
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

  async runOnce(now = new Date()): Promise<ReportsCleanupResult | null> {
    if (this.running) {
      return null;
    }
    this.running = true;
    try {
      const result: ReportsCleanupResult = {
        purgedReportTexts: await this.reports.purgeRejectedText(now),
        purgedNotifications: await this.notifications.purgeExpired(now),
        purgedUsageDays: await this.history.purgeUsage(now),
      };
      this.jobs.markCleanup(now);
      return result;
    } catch (error: unknown) {
      const name = error instanceof Error ? error.name : 'UNKNOWN';
      this.logger.warn(`Reports cleanup failed (${name})`);
      return null;
    } finally {
      this.running = false;
    }
  }
}
