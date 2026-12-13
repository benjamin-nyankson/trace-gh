import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { PROPOSED_RETENTION_DEFAULTS } from '@tracegh/constants';
import { JobStatusService } from '../common/job-status.service.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { LookupHistoryService } from '../numbers/lookup-history.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReportsService } from './reports.service.js';

export interface ReportsCleanupResult {
  purgedReportTexts: number;
  purgedNotifications: number;
  purgedUsageDays: number;
  purgedLookupHistory: number;
  purgedAuditLogs: number;
  purgedRefreshSessions: number;
}

const DAY_MS = 24 * 60 * 60_000;

/**
 * Privacy retention sweep (in-process timer). Covers report text, notifications, lookup
 * usage counts and masked lookup history, audit events (12 months) and expired sign-in
 * sessions. Location points are purged by the sharing sweep. Not-approved report text is also hidden on read once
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
    private readonly prisma: PrismaService,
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
        purgedLookupHistory: await this.history.purgeExpired(now),
        purgedAuditLogs: await this.purgeAuditLogs(now),
        purgedRefreshSessions: await this.purgeRefreshSessions(now),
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

  /** Audit events are append-only for 12 months, then deleted (approved on screen 22). */
  private async purgeAuditLogs(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - PROPOSED_RETENTION_DEFAULTS.auditLogDays * DAY_MS);
    const result = await this.prisma.auditLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
    return result.count;
  }

  /**
   * Expired refresh sessions can never be used again, so their rows (token hash, family and
   * browser label) are deleted after a short grace period. Revoked but unexpired rows stay,
   * because reuse detection needs them until they expire.
   */
  private async purgeRefreshSessions(now: Date): Promise<number> {
    const cutoff = new Date(
      now.getTime() - PROPOSED_RETENTION_DEFAULTS.refreshSessionGraceDays * DAY_MS,
    );
    const result = await this.prisma.refreshSession.deleteMany({
      where: { expiresAt: { lt: cutoff } },
    });
    return result.count;
  }
}
