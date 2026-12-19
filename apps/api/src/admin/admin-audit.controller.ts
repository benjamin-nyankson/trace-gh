import { Controller, Get, Header, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { PAGINATION, ROLES, type Role } from '@tracegh/constants';
import type { ApiSuccess, AuditEventDto, AuditPageMeta } from '@tracegh/types';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';
import { AuditService } from '../audit/audit.service.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';

const OUTCOMES = ['SUCCESS', 'FAILURE', 'DENIED'] as const;

export class AuditQueryDto {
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

  @ApiPropertyOptional({ example: 'AUTH_LOGIN', description: 'Exact action code' })
  @IsOptional()
  @Matches(/^[A-Z][A-Z_]{1,63}$/)
  action?: string;

  @ApiPropertyOptional({ enum: OUTCOMES })
  @IsOptional()
  @IsIn(OUTCOMES)
  outcome?: (typeof OUTCOMES)[number];

  @ApiPropertyOptional({ format: 'date-time', description: 'Events at or after this time' })
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ format: 'date-time', description: 'Events before this time' })
  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;
}

class AuditEvent implements AuditEventDto {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', format: 'uuid' }) id!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'usr_…3f9a',
    description: 'Masked actor reference; null when no account was involved',
  })
  actorRef!: string | null;
  @ApiProperty({ enum: ROLES, nullable: true, example: 'USER' }) actorRole!: Role | null;
  @ApiProperty({ example: 'AUTH_LOGIN' }) action!: string;
  @ApiProperty({ example: 'User' }) resourceType!: string;
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', type: String, nullable: true })
  resourceId!: string | null;
  @ApiProperty({ enum: OUTCOMES }) outcome!: AuditEventDto['outcome'];
  @ApiProperty({ example: 'req_8f2c41a9' }) requestId!: string;
  @ApiProperty({ example: '2026-12-13T10:15:00.000Z', format: 'date-time' }) createdAt!: string;
}

class AuditFiltersMeta {
  @ApiProperty({ example: 'AUTH_LOGIN', type: String, nullable: true }) action!: string | null;
  @ApiProperty({ example: 'FAILURE', type: String, nullable: true }) outcome!: string | null;
  @ApiProperty({ example: '2026-12-01', type: String, nullable: true }) from!: string | null;
  @ApiProperty({ example: '2026-12-13', type: String, nullable: true }) to!: string | null;
}

class AuditMeta implements AuditPageMeta {
  @ApiProperty({ example: '7d9f1c2e-4b5a-4c3d-9e8f-1a2b3c4d5e6f', type: String, nullable: true })
  nextCursor!: string | null;
  @ApiProperty({ example: 20 }) limit!: number;
  @ApiProperty({ type: AuditFiltersMeta }) filters!: AuditFiltersMeta;
}

class AuditListResponse implements ApiSuccess<AuditEventDto[], AuditPageMeta> {
  @ApiProperty({ type: [AuditEvent] }) data!: AuditEvent[];
  @ApiProperty({ type: AuditMeta }) meta!: AuditMeta;
}

class AuditActionsResponse implements ApiSuccess<string[]> {
  @ApiProperty({ type: [String], example: ['AUTH_LOGIN', 'REPORT_SUBMITTED'] }) data!: string[];
}

/** Redacted audit trail for administrators. Contains no coordinates, tokens or payloads. */
@ApiTags('admin')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@ApiForbiddenResponse({ type: ErrorResponse })
@Roles('ADMIN')
@Controller('admin/audit')
export class AdminAuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Redacted audit events (admin only)',
    description:
      'Newest first. Filter by action, outcome and time range. Actors are masked references.',
  })
  @ApiOkResponse({ type: AuditListResponse })
  async list(@Query() query: AuditQueryDto): Promise<ApiSuccess<AuditEventDto[], AuditPageMeta>> {
    const limit = query.limit ?? PAGINATION.defaultLimit;
    const { items, meta } = await this.audit.list(
      limit,
      {
        action: query.action,
        outcome: query.outcome,
        from: query.from ? new Date(query.from) : undefined,
        to: query.to ? new Date(query.to) : undefined,
      },
      query.cursor,
    );
    return {
      data: items,
      meta: {
        ...meta,
        filters: {
          action: query.action ?? null,
          outcome: query.outcome ?? null,
          from: query.from ?? null,
          to: query.to ?? null,
        },
      },
    };
  }

  @Get('actions')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Action codes present in the audit log (admin only)' })
  @ApiOkResponse({ type: AuditActionsResponse })
  async actions(): Promise<ApiSuccess<string[]>> {
    return { data: await this.audit.actions() };
  }
}
