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
import { PAGINATION } from '@tracegh/constants';
import type { ApiSuccess, AuditEventDto, CursorPageMeta } from '@tracegh/types';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { AuditService } from '../audit/audit.service.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';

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
}

class AuditEvent implements AuditEventDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) actorId!: string | null;
  @ApiProperty({ example: 'AUTH_LOGIN' }) action!: string;
  @ApiProperty({ example: 'User' }) resourceType!: string;
  @ApiProperty({ type: String, nullable: true }) resourceId!: string | null;
  @ApiProperty({ enum: ['SUCCESS', 'FAILURE', 'DENIED'] }) outcome!: AuditEventDto['outcome'];
  @ApiProperty() requestId!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

class CursorMeta implements CursorPageMeta {
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
  @ApiProperty({ example: 20 }) limit!: number;
}

class AuditListResponse implements ApiSuccess<AuditEventDto[], CursorPageMeta> {
  @ApiProperty({ type: [AuditEvent] }) data!: AuditEvent[];
  @ApiProperty({ type: CursorMeta }) meta!: CursorMeta;
}

/** Redacted audit trail for administrators. Contains no coordinates, tokens or payloads. */
@ApiTags('admin')
@ApiCookieAuth('access-cookie')
@Roles('ADMIN')
@Controller('admin/audit')
export class AdminAuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Redacted audit events (admin only)' })
  @ApiOkResponse({ type: AuditListResponse })
  @ApiUnauthorizedResponse({ type: ErrorResponse })
  @ApiForbiddenResponse({ type: ErrorResponse })
  async list(@Query() query: AuditQueryDto): Promise<ApiSuccess<AuditEventDto[], CursorPageMeta>> {
    const { items, meta } = await this.audit.list(
      query.limit ?? PAGINATION.defaultLimit,
      query.cursor,
    );
    return { data: items, meta };
  }
}
