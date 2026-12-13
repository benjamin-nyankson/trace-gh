import { Body, Controller, Get, Header, Post, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { ApiSuccess, DisputeDto } from '@tracegh/types';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { CurrentAuth, ReqMeta } from '../auth/decorators/current-auth.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';
import { LookupRateLimitGuard } from '../numbers/lookup-rate-limit.guard.js';
import { DisputesService } from './disputes.service.js';
import { CreateDisputeDto, DisputeListResponse, DisputeResponse } from './dto/reports.dto.js';

/** Disputes from people who say a reported number is theirs. */
@ApiTags('reports')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@Controller('disputes')
export class DisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @UseGuards(LookupRateLimitGuard)
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Dispute the reports about your number',
    description:
      'Covers the reports counting now. While open, checks show "dispute under review". Needs a verified email; shares the lookup limits; 3 disputes per day.',
  })
  @ApiCreatedResponse({ type: DisputeResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'EMAIL_NOT_VERIFIED or CSRF' })
  @ApiConflictResponse({
    type: ErrorResponse,
    description: 'details.reason DISPUTE_OPEN or NOTHING_TO_DISPUTE',
  })
  @ApiTooManyRequestsResponse({ type: ErrorResponse })
  async create(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Body() body: CreateDisputeDto,
  ): Promise<ApiSuccess<DisputeDto>> {
    return { data: await this.disputes.create(auth, body, meta) };
  }

  @Get('mine')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Disputes you raised, with the moderator’s reason once decided' })
  @ApiOkResponse({ type: DisputeListResponse })
  async mine(@CurrentAuth() auth: AuthContext): Promise<ApiSuccess<DisputeDto[]>> {
    return { data: await this.disputes.listMine(auth.userId) };
  }
}
