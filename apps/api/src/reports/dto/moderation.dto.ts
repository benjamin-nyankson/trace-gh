import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  GHANA_REGION_CODES,
  type GhanaRegionCode,
  PAGINATION,
  REPORT_CATEGORY_CODES,
  REPORT_LIMITS,
  REPORT_SIGNAL_LABELS,
  type ReportCategory,
  type ReportSignalLabel,
} from '@tracegh/constants';
import type {
  ApiSuccess,
  CursorPageMeta,
  ModerationDisputeDto,
  ModerationDisputeItemDto,
  ModerationQueueItemDto,
  ModerationReportDto,
  ModerationSummaryDto,
} from '@tracegh/types';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ModerationQueueQueryDto {
  @ApiPropertyOptional({ enum: REPORT_CATEGORY_CODES })
  @IsOptional()
  @IsIn(REPORT_CATEGORY_CODES)
  category?: ReportCategory;

  @ApiPropertyOptional({ enum: ['oldest', 'newest'], default: 'oldest' })
  @IsOptional()
  @IsIn(['oldest', 'newest'])
  sort?: 'oldest' | 'newest';

  @ApiPropertyOptional({ format: 'uuid', description: 'nextCursor from the previous page' })
  @IsOptional()
  @IsUUID()
  cursor?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: PAGINATION.maxLimit,
    default: PAGINATION.defaultLimit,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAGINATION.maxLimit)
  limit?: number;
}

export class ReviewReportDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'], example: 'REJECT' })
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @ApiProperty({
    minLength: REPORT_LIMITS.decisionReasonMinLength,
    maxLength: REPORT_LIMITS.decisionReasonMaxLength,
    description: 'Required for every decision. The reporter sees it if the report is not approved.',
    example: 'The description names another person. Reports can’t include personal data.',
  })
  @IsString()
  @MinLength(REPORT_LIMITS.decisionReasonMinLength)
  @MaxLength(REPORT_LIMITS.decisionReasonMaxLength)
  reason!: string;
}

export class ReviewDisputeDto {
  @ApiProperty({ enum: ['UPHOLD', 'DISMISS'], example: 'UPHOLD' })
  @IsIn(['UPHOLD', 'DISMISS'])
  decision!: 'UPHOLD' | 'DISMISS';

  @ApiProperty({
    example: 'Not enough detail to approve.',
    minLength: REPORT_LIMITS.decisionReasonMinLength,
    maxLength: REPORT_LIMITS.decisionReasonMaxLength,
    description: 'Required. The person who disputed sees it.',
  })
  @IsString()
  @MinLength(REPORT_LIMITS.decisionReasonMinLength)
  @MaxLength(REPORT_LIMITS.decisionReasonMaxLength)
  reason!: string;
}

class ModerationSummary implements ModerationSummaryDto {
  @ApiProperty({ example: 27 }) pendingReports!: number;
  @ApiProperty({ example: 5 }) waitingOverThreeDays!: number;
  @ApiProperty({ example: 4 }) openDisputes!: number;
}

export class ModerationSummaryResponse implements ApiSuccess<ModerationSummaryDto> {
  @ApiProperty({ type: ModerationSummary }) data!: ModerationSummary;
}

class QueueItem implements ModerationQueueItemDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'RPT-7K2Q-49' }) reference!: string;
  @ApiProperty({ example: '+233 55 *** **56' }) maskedNumber!: string;
  @ApiProperty({ enum: REPORT_CATEGORY_CODES }) category!: ReportCategory;
  @ApiProperty({ example: '2026-12-13T10:15:00.000Z', format: 'date-time' }) submittedAt!: string;
  @ApiProperty({ example: false, description: 'The reporter asked for another review.' })
  reReview!: boolean;
}

class CursorMeta implements CursorPageMeta {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', type: String, nullable: true })
  nextCursor!: string | null;
  @ApiProperty({ example: 20 }) limit!: number;
}

export class ModerationQueueResponse implements ApiSuccess<
  ModerationQueueItemDto[],
  CursorPageMeta
> {
  @ApiProperty({ type: [QueueItem] }) data!: QueueItem[];
  @ApiProperty({ type: CursorMeta }) meta!: CursorMeta;
}

class PreviousReview {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) decision!: 'APPROVE' | 'REJECT';
  @ApiProperty({ example: 'Not enough detail to approve.' }) reason!: string;
  @ApiProperty({ example: '2026-12-13T10:15:00.000Z', format: 'date-time' }) at!: string;
}

class NumberContext {
  @ApiProperty({ enum: REPORT_SIGNAL_LABELS }) label!: ReportSignalLabel;
  @ApiProperty({ example: 2 }) pendingReports!: number;
  @ApiProperty({ example: 0 }) openDisputes!: number;
}

class ModerationReport extends QueueItem implements ModerationReportDto {
  @ApiProperty({
    example: 'Caller said they were from my bank and asked for my mobile money PIN.',
    description: 'Phone numbers already removed.',
  })
  description!: string;
  @ApiProperty({
    example: '2026-12-10T08:30:00.000Z',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  incidentAt!: string | null;
  @ApiProperty({ enum: GHANA_REGION_CODES, nullable: true }) regionCode!: GhanaRegionCode | null;
  @ApiProperty({ example: 1 }) redactedNumberCount!: number;
  @ApiProperty({ type: PreviousReview, nullable: true }) previousReview!: PreviousReview | null;
  @ApiProperty({ type: NumberContext }) numberContext!: NumberContext;
}

export class ModerationReportResponse implements ApiSuccess<ModerationReportDto> {
  @ApiProperty({ type: ModerationReport }) data!: ModerationReport;
}

class DisputeItem implements ModerationDisputeItemDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'DSP-4H7P-03' }) reference!: string;
  @ApiProperty({ example: '+233 27 *** **98' }) maskedNumber!: string;
  @ApiProperty({ example: '2026-12-13T10:15:00.000Z', format: 'date-time' }) openedAt!: string;
  @ApiProperty({ example: 2 }) reportCount!: number;
  @ApiProperty({ enum: REPORT_CATEGORY_CODES, isArray: true }) categories!: ReportCategory[];
}

export class ModerationDisputeQueueResponse implements ApiSuccess<ModerationDisputeItemDto[]> {
  @ApiProperty({ type: [DisputeItem] }) data!: DisputeItem[];
}

class CoveredReport {
  @ApiProperty({ example: 'RPT-5FA1-02' }) reference!: string;
  @ApiProperty({ enum: REPORT_CATEGORY_CODES }) category!: ReportCategory;
  @ApiProperty({ type: String, nullable: true, example: '2026-10' }) approvedMonth!: string | null;
}

class ModerationDispute extends DisputeItem implements ModerationDisputeDto {
  @ApiProperty({
    example: 'This number was reassigned to me in March; the reports are about the previous owner.',
  })
  statement!: string;
  @ApiProperty({ type: [CoveredReport] }) reports!: CoveredReport[];
}

export class ModerationDisputeResponse implements ApiSuccess<ModerationDisputeDto> {
  @ApiProperty({ type: ModerationDispute }) data!: ModerationDispute;
}

class DecisionResult {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'REJECTED' }) status!: string;
}

export class DecisionResponse implements ApiSuccess<{ id: string; status: string }> {
  @ApiProperty({ type: DecisionResult }) data!: DecisionResult;
}
