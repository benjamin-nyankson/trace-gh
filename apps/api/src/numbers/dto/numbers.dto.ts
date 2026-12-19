import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  GHANA_NUMBERING,
  LOOKUP_DISCLAIMERS,
  PAGINATION,
  REPORT_SIGNAL_LABELS,
  type ReportSignalLabel,
} from '@tracegh/constants';
import type {
  ApiSuccess,
  CursorPageMeta,
  LookupHistoryItemDto,
  NetworkProviderDto,
  NumberLookupResultDto,
  OriginalAllocationDto,
  PhoneNumberType,
  ReportSummaryDto,
} from '@tracegh/types';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';

/** All examples use a fictional placeholder number or masked forms. */
const EXAMPLE_E164 = '+233240000000';
const EXAMPLE_MASKED = '+233 24 *** **00';
const EXAMPLE_SOURCE =
  'https://www.nca.org.gh/wp-content/uploads/2021/11/NUMBERING-PLAN-FOR-GHANA.pdf';
const EXAMPLE_DATASET = 'NCA-NNP-2021-11';

const NUMBER_TYPES: PhoneNumberType[] = [
  'MOBILE',
  'FIXED_LINE',
  'FIXED_LINE_OR_MOBILE',
  'TOLL_FREE',
  'PREMIUM_RATE',
  'SHARED_COST',
  'VOIP',
  'PERSONAL_NUMBER',
  'PAGER',
  'UAN',
  'VOICEMAIL',
  'UNKNOWN',
];

export class NumberLookupDto {
  @ApiProperty({
    description:
      'Exactly one Ghana number: local (024 000 0000), +233 24 000 0000, 233… or 00233…. Spaces, dots, dashes and brackets are allowed; letters and extensions are not.',
    minLength: 1,
    maxLength: GHANA_NUMBERING.maxInputLength,
    example: '024 000 0000',
  })
  @IsString()
  @Length(1, GHANA_NUMBERING.maxInputLength)
  number!: string;

  @ApiPropertyOptional({
    example: false,
    description:
      'Opt in to keep a masked entry in your own lookup history (7 days). Off by default.',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  saveToHistory?: boolean;
}

class OriginalAllocation implements OriginalAllocationDto {
  @ApiProperty({ example: 'MTN_GHANA' }) providerCode!: string;
  @ApiProperty({ example: 'MTN Ghana', description: 'Assignee name as published in the source.' })
  providerName!: string;
  @ApiProperty({ example: '24', description: 'Matched leading digits (longest prefix).' })
  prefix!: string;
  @ApiProperty({ example: EXAMPLE_SOURCE }) sourceUrl!: string;
  @ApiProperty({ example: EXAMPLE_DATASET }) datasetVersion!: string;
}

class ReportSummary implements ReportSummaryDto {
  @ApiProperty({
    enum: REPORT_SIGNAL_LABELS,
    example: 'NO_REPORTS',
    description:
      'Neutral label from counting reports only (approved in the last 12 months, one per reporter, not set aside by an upheld dispute): allegations, not proof. UNAVAILABLE when the number-key secret is not configured.',
  })
  label!: ReportSignalLabel;

  @ApiProperty({
    type: Boolean,
    nullable: true,
    example: false,
    description:
      'Someone who says they use the number asked moderators to look again. Null when the signal is unavailable. Exact report counts are never returned.',
  })
  disputeUnderReview!: boolean | null;
}

class NumberLookupResult implements NumberLookupResultDto {
  @ApiProperty({ example: EXAMPLE_E164, description: 'E.164 form of the submitted number.' })
  normalized!: string;
  @ApiProperty({ example: '024 000 0000' }) nationalFormat!: string;
  @ApiProperty({ example: EXAMPLE_MASKED }) maskedNumber!: string;
  @ApiProperty({ example: true, description: 'Length is plausible. Not proof of service.' })
  possibleFormat!: boolean;
  @ApiProperty({
    example: true,
    description: 'Matches known number patterns. Not proof of service.',
  })
  validFormat!: boolean;
  @ApiProperty({ enum: NUMBER_TYPES, example: 'MOBILE' }) numberType!: PhoneNumberType;
  @ApiProperty({ enum: ['FOUND', 'UNKNOWN'], example: 'FOUND' })
  allocationStatus!: 'FOUND' | 'UNKNOWN';
  @ApiProperty({ type: OriginalAllocation, nullable: true })
  originalProvider!: OriginalAllocation | null;
  @ApiProperty({
    type: 'null',
    nullable: true,
    example: null,
    description: 'Always null: there is no authorized carrier integration.',
  })
  currentProvider!: null;
  @ApiProperty({ enum: ['UNAVAILABLE'], example: 'UNAVAILABLE' })
  currentProviderStatus!: 'UNAVAILABLE';
  @ApiProperty({ type: ReportSummary }) reportSummary!: ReportSummary;
  @ApiProperty({ type: String, nullable: true, example: EXAMPLE_DATASET })
  datasetVersion!: string | null;
  @ApiProperty({ example: false }) savedToHistory!: boolean;
  @ApiProperty({ type: [String], example: [...LOOKUP_DISCLAIMERS] }) disclaimers!: string[];
}

export class NumberLookupResponse implements ApiSuccess<NumberLookupResultDto> {
  @ApiProperty({ type: NumberLookupResult }) data!: NumberLookupResult;
}

class ProviderPrefix {
  @ApiProperty({ example: '24' }) prefix!: string;
  @ApiProperty({ format: 'date-time', example: '2021-11-01T00:00:00.000Z' }) effectiveFrom!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true, example: null })
  effectiveTo!: string | null;
  @ApiProperty({ example: EXAMPLE_DATASET }) datasetVersion!: string;
}

class NetworkProvider implements NetworkProviderDto {
  @ApiProperty({ example: 'MTN_GHANA' }) code!: string;
  @ApiProperty({ example: 'MTN Ghana' }) name!: string;
  @ApiProperty({ example: EXAMPLE_SOURCE }) sourceUrl!: string;
  @ApiProperty({ type: [ProviderPrefix] }) prefixes!: ProviderPrefix[];
}

export class NetworkProviderListResponse implements ApiSuccess<NetworkProviderDto[]> {
  @ApiProperty({ type: [NetworkProvider] }) data!: NetworkProvider[];
}

export class LookupHistoryQueryDto {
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

class LookupHistoryItem implements LookupHistoryItemDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['LOOKUP', 'SCAM_CHECK'], example: 'LOOKUP' })
  kind!: 'LOOKUP' | 'SCAM_CHECK';
  @ApiProperty({ example: EXAMPLE_MASKED }) maskedNumber!: string;
  @ApiProperty({ type: String, nullable: true, example: 'MTN Ghana' })
  originalProvider!: string | null;
  @ApiProperty({ enum: REPORT_SIGNAL_LABELS, nullable: true, example: 'NO_REPORTS' })
  reportLabel!: ReportSignalLabel | null;
  @ApiProperty({ format: 'date-time', example: '2026-12-12T09:00:00.000Z' }) createdAt!: string;
}

class CursorMeta implements CursorPageMeta {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', type: String, nullable: true })
  nextCursor!: string | null;
  @ApiProperty({ example: PAGINATION.defaultLimit }) limit!: number;
}

export class LookupHistoryListResponse implements ApiSuccess<
  LookupHistoryItemDto[],
  CursorPageMeta
> {
  @ApiProperty({ type: [LookupHistoryItem] }) data!: LookupHistoryItem[];
  @ApiProperty({ type: CursorMeta }) meta!: CursorMeta;
}
