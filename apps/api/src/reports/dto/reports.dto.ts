import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CATEGORY_SHARES,
  type CategoryShare,
  DISPUTE_STATUSES,
  type DisputeStatus,
  FRAUD_REPORT_STATUSES,
  type FraudReportStatus,
  GHANA_REGION_CODES,
  type GhanaRegionCode,
  PAGINATION,
  REPORT_CATEGORY_CODES,
  REPORT_LIMITS,
  REPORT_SIGNAL_LABELS,
  type ReportCategory,
  type ReportSignalLabel,
  SCAM_CHECK_DISCLAIMERS,
} from '@tracegh/constants';
import type {
  ApiSuccess,
  CursorPageMeta,
  DisputeDto,
  FraudReportDto,
  RegionAggregateDto,
  RegionAggregatesDto,
  ReportTimelineEntryDto,
  ScamCheckCategoryDto,
  ScamCheckResultDto,
} from '@tracegh/types';
import { Type } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

const EXAMPLE_NUMBER = '024 000 0000';

export class ScamCheckDto {
  @ApiProperty({ example: EXAMPLE_NUMBER, description: 'One Ghana number, local or +233 format.' })
  @IsString()
  @MaxLength(32)
  number!: string;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Save the masked number and label to your 7-day lookup history.',
  })
  @IsOptional()
  @IsBoolean()
  saveToHistory?: boolean;
}

export class CreateReportDto {
  @ApiProperty({ example: EXAMPLE_NUMBER, description: 'The Ghana number you are reporting.' })
  @IsString()
  @MaxLength(32)
  number!: string;

  @ApiProperty({ enum: REPORT_CATEGORY_CODES, example: 'MOBILE_MONEY' })
  @IsIn(REPORT_CATEGORY_CODES)
  category!: ReportCategory;

  @ApiProperty({
    minLength: REPORT_LIMITS.descriptionMinLength,
    maxLength: REPORT_LIMITS.descriptionMaxLength,
    description:
      'What happened. Phone numbers are removed automatically; do not include anyone else’s personal data.',
    example: 'They said I had received money by mistake and asked for my PIN to reverse it.',
  })
  @IsString()
  @MinLength(REPORT_LIMITS.descriptionMinLength)
  @MaxLength(REPORT_LIMITS.descriptionMaxLength)
  description!: string;

  @ApiPropertyOptional({ format: 'date', example: '2026-12-11' })
  @IsOptional()
  @IsISO8601({ strict: true })
  incidentAt?: string;

  @ApiPropertyOptional({
    enum: GHANA_REGION_CODES,
    description: 'Optional. Only used in region totals of 10 or more reports.',
  })
  @IsOptional()
  @IsIn(GHANA_REGION_CODES)
  regionCode?: GhanaRegionCode;

  @ApiProperty({
    example: true,
    description:
      'Confirms the report is true to the best of your knowledge and has no one else’s personal data.',
  })
  @Equals(true)
  confirm!: true;
}

export class UpdateReportDto {
  @ApiPropertyOptional({ enum: REPORT_CATEGORY_CODES })
  @IsOptional()
  @IsIn(REPORT_CATEGORY_CODES)
  category?: ReportCategory;

  @ApiPropertyOptional({
    example: 'Caller said they were from my bank and asked for my mobile money PIN.',
    minLength: REPORT_LIMITS.descriptionMinLength,
    maxLength: REPORT_LIMITS.descriptionMaxLength,
  })
  @IsOptional()
  @IsString()
  @MinLength(REPORT_LIMITS.descriptionMinLength)
  @MaxLength(REPORT_LIMITS.descriptionMaxLength)
  description?: string;

  @ApiPropertyOptional({
    example: '2026-12-10T08:30:00.000Z',
    type: String,
    format: 'date',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601({ strict: true })
  incidentAt?: string | null;

  @ApiPropertyOptional({ enum: GHANA_REGION_CODES, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(GHANA_REGION_CODES)
  regionCode?: GhanaRegionCode | null;
}

export class ConfirmDto {
  @ApiProperty({ example: true })
  @Equals(true)
  confirm!: true;
}

export class CreateDisputeDto {
  @ApiProperty({ example: EXAMPLE_NUMBER, description: 'The number you say is yours.' })
  @IsString()
  @MaxLength(32)
  number!: string;

  @ApiProperty({
    minLength: REPORT_LIMITS.disputeStatementMinLength,
    maxLength: REPORT_LIMITS.disputeStatementMaxLength,
    example: 'I got this number from the network in September. The reports are about someone else.',
  })
  @IsString()
  @MinLength(REPORT_LIMITS.disputeStatementMinLength)
  @MaxLength(REPORT_LIMITS.disputeStatementMaxLength)
  statement!: string;

  @ApiProperty({ example: true, description: 'Confirms you use this number.' })
  @Equals(true)
  confirm!: true;
}

export class ListQueryDto {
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

// ---------------------------------------------------------------- responses

class ScamCheckCategory implements ScamCheckCategoryDto {
  @ApiProperty({ enum: REPORT_CATEGORY_CODES }) category!: ReportCategory;
  @ApiProperty({
    enum: CATEGORY_SHARES,
    nullable: true,
    description: 'Most, some or few; null with fewer than 3 counting reports.',
  })
  share!: CategoryShare | null;
}

class ScamCheckResult implements ScamCheckResultDto {
  @ApiProperty({ example: '+233 24 *** **00' }) maskedNumber!: string;
  @ApiProperty({ example: EXAMPLE_NUMBER }) nationalFormat!: string;
  @ApiProperty({ enum: REPORT_SIGNAL_LABELS, example: 'LIMITED_REPORTS' })
  label!: ReportSignalLabel;
  @ApiProperty({ type: String, nullable: true, example: '2026-11' })
  mostRecentApprovedMonth!: string | null;
  @ApiProperty({ example: false }) disputeUnderReview!: boolean;
  @ApiProperty({ type: [ScamCheckCategory] }) categories!: ScamCheckCategory[];
  @ApiProperty({ example: false }) savedToHistory!: boolean;
  @ApiProperty({ type: [String], example: [...SCAM_CHECK_DISCLAIMERS] }) disclaimers!: string[];
}

export class ScamCheckResponse implements ApiSuccess<ScamCheckResultDto> {
  @ApiProperty({ type: ScamCheckResult }) data!: ScamCheckResult;
}

class ReportTimelineEntry implements ReportTimelineEntryDto {
  @ApiProperty({
    enum: ['SUBMITTED', 'CORRECTED', 'REVIEWED', 'REREVIEW_REQUESTED', 'WITHDRAWN', 'SET_ASIDE'],
  })
  type!: ReportTimelineEntryDto['type'];
  @ApiProperty({ example: '2026-12-13T10:15:00.000Z', format: 'date-time' }) at!: string;
  @ApiProperty({ enum: ['APPROVE', 'REJECT'], nullable: true })
  decision!: 'APPROVE' | 'REJECT' | null;
  @ApiProperty({
    example: 'Not enough detail to approve.',
    type: String,
    nullable: true,
    description: 'Moderator’s reason, shown only when the report was not approved.',
  })
  reason!: string | null;
}

class FraudReport implements FraudReportDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'RPT-7K2Q-49' }) reference!: string;
  @ApiProperty({ example: '+233 24 *** **00' }) maskedNumber!: string;
  @ApiProperty({ enum: REPORT_CATEGORY_CODES }) category!: ReportCategory;
  @ApiProperty({
    example: 'Caller said they were from my bank and asked for my mobile money PIN.',
    type: String,
    nullable: true,
  })
  description!: string | null;
  @ApiProperty({
    example: '2026-12-10T08:30:00.000Z',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  incidentAt!: string | null;
  @ApiProperty({ enum: GHANA_REGION_CODES, nullable: true }) regionCode!: GhanaRegionCode | null;
  @ApiProperty({ enum: FRAUD_REPORT_STATUSES }) status!: FraudReportStatus;
  @ApiProperty({ example: false }) counting!: boolean;
  @ApiProperty({ example: 0 }) redactedNumberCount!: number;
  @ApiProperty({ example: true }) canCorrect!: boolean;
  @ApiProperty({ example: true }) canWithdraw!: boolean;
  @ApiProperty({ example: false }) canRequestReview!: boolean;
  @ApiProperty({ example: '2026-12-13T10:15:00.000Z', format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: [ReportTimelineEntry] }) timeline!: ReportTimelineEntry[];
}

export class FraudReportResponse implements ApiSuccess<FraudReportDto> {
  @ApiProperty({ type: FraudReport }) data!: FraudReport;
}

class CursorMeta implements CursorPageMeta {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', type: String, nullable: true })
  nextCursor!: string | null;
  @ApiProperty({ example: 20 }) limit!: number;
}

export class FraudReportListResponse implements ApiSuccess<FraudReportDto[], CursorPageMeta> {
  @ApiProperty({ type: [FraudReport] }) data!: FraudReport[];
  @ApiProperty({ type: CursorMeta }) meta!: CursorMeta;
}

class Dispute implements DisputeDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'DSP-4H7P-03' }) reference!: string;
  @ApiProperty({ example: '+233 27 *** **98' }) maskedNumber!: string;
  @ApiProperty({ enum: DISPUTE_STATUSES }) status!: DisputeStatus;
  @ApiProperty({
    example: 'This number was reassigned to me in March; the reports are about the previous owner.',
  })
  statement!: string;
  @ApiProperty({ example: 2 }) reportCount!: number;
  @ApiProperty({ example: 'The reports predate the current owner.', type: String, nullable: true })
  decisionReason!: string | null;
  @ApiProperty({ example: '2026-12-13T10:15:00.000Z', format: 'date-time' }) createdAt!: string;
  @ApiProperty({ example: null, type: String, format: 'date-time', nullable: true }) resolvedAt!:
    string | null;
}

export class DisputeResponse implements ApiSuccess<DisputeDto> {
  @ApiProperty({ type: Dispute }) data!: Dispute;
}

export class DisputeListResponse implements ApiSuccess<DisputeDto[]> {
  @ApiProperty({ type: [Dispute] }) data!: Dispute[];
}

class RegionAggregate implements RegionAggregateDto {
  @ApiProperty({ enum: GHANA_REGION_CODES }) regionCode!: GhanaRegionCode;
  @ApiProperty({ example: 'Greater Accra' }) name!: string;
  @ApiProperty({ type: Number, nullable: true, example: null }) reportCount!: number | null;
  @ApiProperty({ example: true }) suppressed!: boolean;
}

class RegionAggregates implements RegionAggregatesDto {
  @ApiProperty({ example: 10 }) threshold!: number;
  @ApiProperty({ example: 12 }) windowMonths!: number;
  @ApiProperty({ type: [RegionAggregate] }) regions!: RegionAggregate[];
}

export class RegionAggregatesResponse implements ApiSuccess<RegionAggregatesDto> {
  @ApiProperty({ type: RegionAggregates }) data!: RegionAggregates;
}
