import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { PAGINATION } from '@tracegh/constants';
import type {
  ApiSuccess,
  CursorPageMeta,
  ModerationDisputeDto,
  ModerationDisputeItemDto,
  ModerationQueueItemDto,
  ModerationReportDto,
  ModerationSummaryDto,
} from '@tracegh/types';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { CurrentAuth, ReqMeta } from '../auth/decorators/current-auth.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';
import {
  DecisionResponse,
  ModerationDisputeQueueResponse,
  ModerationDisputeResponse,
  ModerationQueueQueryDto,
  ModerationQueueResponse,
  ModerationReportResponse,
  ModerationSummaryResponse,
  ReviewDisputeDto,
  ReviewReportDto,
} from './dto/moderation.dto.js';
import { ModerationService } from './moderation.service.js';

/**
 * Moderation (MODERATOR and ADMIN). Reporters and people who dispute are never identified,
 * numbers stay masked, you can't decide on your own reports or disputes, and every
 * decision needs a reason and is audited.
 */
@ApiTags('moderation')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@ApiForbiddenResponse({ type: ErrorResponse, description: 'Not a moderator or administrator' })
@Roles('MODERATOR', 'ADMIN')
@Controller('moderation')
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get('summary')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Queue counts' })
  @ApiOkResponse({ type: ModerationSummaryResponse })
  async summary(@CurrentAuth() auth: AuthContext): Promise<ApiSuccess<ModerationSummaryDto>> {
    return { data: await this.moderation.summary(auth.userId) };
  }

  @Get('reports')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Pending reports, oldest first by default' })
  @ApiOkResponse({ type: ModerationQueueResponse })
  async queue(
    @CurrentAuth() auth: AuthContext,
    @Query() query: ModerationQueueQueryDto,
  ): Promise<ApiSuccess<ModerationQueueItemDto[], CursorPageMeta>> {
    const { items, meta } = await this.moderation.queue(
      auth.userId,
      query,
      query.limit ?? PAGINATION.defaultLimit,
    );
    return { data: items, meta };
  }

  @Get('reports/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'One pending report to review' })
  @ApiOkResponse({ type: ModerationReportResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  async report(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ApiSuccess<ModerationReportDto>> {
    return { data: await this.moderation.report(auth.userId, id) };
  }

  @Post('reports/:id/review')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Approve or reject a report, with a reason' })
  @ApiOkResponse({ type: DecisionResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiConflictResponse({ type: ErrorResponse, description: 'Already decided' })
  async reviewReport(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ReviewReportDto,
  ): Promise<ApiSuccess<{ id: string; status: string }>> {
    return {
      data: await this.moderation.reviewReport(auth, id, body.decision, body.reason, meta),
    };
  }

  @Get('disputes')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Open disputes, oldest first' })
  @ApiOkResponse({ type: ModerationDisputeQueueResponse })
  async disputes(
    @CurrentAuth() auth: AuthContext,
  ): Promise<ApiSuccess<ModerationDisputeItemDto[]>> {
    return { data: await this.moderation.disputes(auth.userId) };
  }

  @Get('disputes/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'One open dispute' })
  @ApiOkResponse({ type: ModerationDisputeResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  async dispute(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ApiSuccess<ModerationDisputeDto>> {
    return { data: await this.moderation.dispute(auth.userId, id) };
  }

  @Post('disputes/:id/review')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Uphold or dismiss a dispute, with a reason',
    description: 'Upholding stops counting only the reports the dispute lists; they are kept.',
  })
  @ApiOkResponse({ type: DecisionResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiConflictResponse({ type: ErrorResponse, description: 'Already decided' })
  async reviewDispute(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ReviewDisputeDto,
  ): Promise<ApiSuccess<{ id: string; status: string }>> {
    return {
      data: await this.moderation.reviewDispute(auth, id, body.decision, body.reason, meta),
    };
  }
}
