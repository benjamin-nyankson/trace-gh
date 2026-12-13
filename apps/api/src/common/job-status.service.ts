import { Global, Injectable, Module } from '@nestjs/common';

/**
 * In-process record of background job runs, for the admin overview's system health panel.
 * Single-instance POC: the value resets on restart (shown as "not run since restart").
 */
@Injectable()
export class JobStatusService {
  private lastCleanup: Date | null = null;

  markCleanup(at: Date = new Date()): void {
    if (!this.lastCleanup || at > this.lastCleanup) {
      this.lastCleanup = at;
    }
  }

  get lastCleanupAt(): Date | null {
    return this.lastCleanup;
  }
}

@Global()
@Module({ providers: [JobStatusService], exports: [JobStatusService] })
export class JobStatusModule {}
