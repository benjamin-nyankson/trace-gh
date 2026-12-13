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
import type { AdminOverviewDto, ApiSuccess } from '@tracegh/types';
import { Type } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';
import { AdminOverviewService } from './admin-overview.service.js';

const PERIODS = [7, 14, 30] as const;

export class AdminOverviewQueryDto {
  @ApiPropertyOptional({ enum: PERIODS, default: 7, description: 'Period in days' })
  @IsOptional()
  @Type(() => Number)
  @IsIn(PERIODS)
  period?: (typeof PERIODS)[number];
}

class AdminOverviewResponse implements ApiSuccess<AdminOverviewDto> {
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      'Platform totals: users, lookups per day (counts only), report and dispute queues, active shares as one total, enrolled devices, shares by length chosen, and system health. No names, emails, numbers or locations.',
    example: {
      periodDays: 7,
      kpis: { users: 12, lookupsToday: 30, reportsPending: 2, activeShares: 1, openDisputes: 0 },
      lookupsPerDay: [{ day: '2026-12-13', count: 30 }],
      health: {
        api: 'up',
        database: 'up',
        liveUpdates: 'up',
        datasetVersion: null,
        lastCleanupAt: null,
      },
    },
  })
  data!: AdminOverviewDto;
}

@ApiTags('admin')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@ApiForbiddenResponse({ type: ErrorResponse, description: 'Admins only (not moderators)' })
@Roles('ADMIN')
@Controller('admin/overview')
export class AdminOverviewController {
  constructor(private readonly overview: AdminOverviewService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Platform totals (admin only)' })
  @ApiOkResponse({ type: AdminOverviewResponse })
  async get(@Query() query: AdminOverviewQueryDto): Promise<ApiSuccess<AdminOverviewDto>> {
    return { data: await this.overview.overview(query.period ?? 7) };
  }
}
