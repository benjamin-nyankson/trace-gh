import { Controller, Get, Header, HttpStatus } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ERROR_CODES } from '@tracegh/constants';
import type { ApiSuccess, HealthStatusDto, ReadinessStatusDto } from '@tracegh/types';
import { Public } from '../auth/decorators/public.decorator.js';
import { AppHttpException } from '../common/app-http.exception.js';
import { ErrorResponse, HealthResponse, ReadinessResponse } from './health.dto.js';
import { HealthService } from './health.service.js';

@ApiTags('health')
@Public()
@Controller()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('health')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Liveness probe',
    description: 'Public and minimal: reports only that the process is serving requests.',
  })
  @ApiOkResponse({ type: HealthResponse })
  liveness(): ApiSuccess<HealthStatusDto> {
    return { data: this.health.liveness() };
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Readiness probe',
    description: 'Deployment health check: verifies required dependencies (PostgreSQL).',
  })
  @ApiOkResponse({ type: ReadinessResponse })
  @ApiServiceUnavailableResponse({
    type: ErrorResponse,
    description: 'A required dependency is unavailable.',
  })
  async readiness(): Promise<ApiSuccess<ReadinessStatusDto>> {
    const readiness = await this.health.readiness();
    if (readiness.status !== 'ready') {
      throw new AppHttpException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ERROR_CODES.NOT_READY,
        'Service dependencies are not ready',
        { checks: readiness.checks },
      );
    }
    return { data: readiness };
  }
}
