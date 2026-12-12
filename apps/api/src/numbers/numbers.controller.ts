import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { ApiSuccess, NetworkProviderDto, NumberLookupResultDto } from '@tracegh/types';
import type { AuthContext } from '../auth/auth-context.js';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';
import { AllocationService } from './allocation.service.js';
import {
  NetworkProviderListResponse,
  NumberLookupDto,
  NumberLookupResponse,
} from './dto/numbers.dto.js';
import { LookupRateLimitGuard } from './lookup-rate-limit.guard.js';
import { NumbersService } from './numbers.service.js';

@ApiTags('numbers')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@Controller('numbers')
export class NumbersController {
  constructor(
    private readonly numbers: NumbersService,
    private readonly allocations: AllocationService,
  ) {}

  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @UseGuards(LookupRateLimitGuard)
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Look up one Ghana number',
    description:
      'Exact single-number lookup: format validity, original range allocation from the cited NCA dataset, and moderated report signal. The current carrier, subscriber identity and location are never available. Rate limited per account (per minute and per day); malformed attempts count. No bulk search or export exists.',
  })
  @ApiOkResponse({ type: NumberLookupResponse })
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: 'INVALID_PHONE_NUMBER with details.reason MALFORMED, NOT_GHANA or INVALID_LENGTH',
    example: {
      code: 'INVALID_PHONE_NUMBER',
      message: 'Enter a Ghana phone number in local (024 XXX XXXX) or +233 format',
      requestId: '3f2b7c1e-9d4a-4e1b-8c2a-1f0e9d8c7b6a',
      details: { reason: 'NOT_GHANA' },
    },
  })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF token missing or invalid' })
  @ApiTooManyRequestsResponse({
    type: ErrorResponse,
    description: 'Per-account lookup limit reached; see the Retry-After header',
  })
  async lookup(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: NumberLookupDto,
  ): Promise<ApiSuccess<NumberLookupResultDto>> {
    return {
      data: await this.numbers.lookup(auth.userId, dto.number, dto.saveToHistory ?? false),
    };
  }

  @Get('providers')
  @ApiOperation({
    summary: 'Number-range allocation metadata',
    description:
      'Providers and prefixes from imported NCA datasets, with source URL and dataset version. Original allocation only; numbers can be ported.',
  })
  @ApiOkResponse({ type: NetworkProviderListResponse })
  async providers(): Promise<ApiSuccess<NetworkProviderDto[]>> {
    return { data: await this.allocations.listProviders() };
  }
}
