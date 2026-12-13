import { Controller, Get, Header } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { ApiSuccess, DashboardDto } from '@tracegh/types';
import type { AuthContext } from '../auth/auth-context.js';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';
import { DashboardService } from './dashboard.service.js';

class DashboardResponse implements ApiSuccess<DashboardDto> {
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      'Your own figures (lookups counted per day, saved history, devices, shares, reports, unread notifications), recent activity from your own records, original allocation and report labels of your saved lookups, and platform-wide moderated categories with totals under 10 hidden. Never coordinates or full numbers.',
    example: {
      generatedAt: '2026-12-13T09:00:00.000Z',
      kpis: {
        lookups7d: 4,
        lookupsPrev7d: 1,
        savedHistory: 2,
        enrolledDevices: 1,
        devicesLastSeenAt: '2026-12-13T08:58:00.000Z',
        sharing: 0,
        viewing: 0,
        reportsPending: 1,
        reportsApproved: 0,
        unreadNotifications: 2,
      },
      activity: [
        {
          type: 'LOOKUP',
          subject: '+233 24 *** **00',
          detail: null,
          at: '2026-12-13T08:40:00.000Z',
        },
      ],
      allocation: [{ key: 'Unknown', label: 'Unknown', count: 1 }],
      signals: [{ key: 'NO_REPORTS', label: 'No reports', count: 2 }],
      categories: { threshold: 10, items: [], suppressed: 0 },
      datasetVersion: null,
    },
  })
  data!: DashboardDto;
}

@ApiTags('dashboard')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Your overview figures (scoped to your own account)' })
  @ApiOkResponse({ type: DashboardResponse })
  async get(@CurrentAuth() auth: AuthContext): Promise<ApiSuccess<DashboardDto>> {
    return { data: await this.dashboard.forUser(auth.userId) };
  }
}
