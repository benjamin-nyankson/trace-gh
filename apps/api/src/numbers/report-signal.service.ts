import { Inject, Injectable } from '@nestjs/common';
import { PROPOSED_MULTIPLE_REPORTS_THRESHOLD } from '@tracegh/constants';
import type { ReportSummaryDto } from '@tracegh/types';
import { hmacSha256 } from '../common/crypto.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Server-side key for an E.164 number (NUMBER_HMAC_KEY, separate from JWT secrets). */
export function numberKey(hmacKey: string, e164: string): string {
  return hmacSha256(hmacKey, e164);
}

export function reportSignalFor(approvedReportCount: number): ReportSummaryDto {
  if (approvedReportCount <= 0) {
    return { label: 'NO_REPORTS', approvedReportCount: 0 };
  }
  return {
    label:
      approvedReportCount >= PROPOSED_MULTIPLE_REPORTS_THRESHOLD
        ? 'MULTIPLE_MODERATED_REPORTS'
        : 'LIMITED_REPORTS',
    approvedReportCount,
  };
}

/**
 * Community signal from APPROVED fraud reports only. Pending, rejected and withdrawn
 * reports never count, and no reporter identity or report text is returned.
 */
@Injectable()
export class ReportSignalService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async summarize(e164: string): Promise<ReportSummaryDto> {
    const key = this.config.NUMBER_HMAC_KEY;
    if (!key) {
      return { label: 'UNAVAILABLE', approvedReportCount: null };
    }
    const count = await this.prisma.fraudReport.count({
      where: { numberKey: numberKey(key, e164), status: 'APPROVED' },
    });
    return reportSignalFor(count);
  }
}
