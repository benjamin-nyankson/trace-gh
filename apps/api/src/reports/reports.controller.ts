import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { PAGINATION } from '@tracegh/constants';
import type {
  ApiSuccess,
  CursorPageMeta,
  FraudReportDto,
  RegionAggregatesDto,
  ScamCheckResultDto,
} from '@tracegh/types';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { CurrentAuth, ReqMeta } from '../auth/decorators/current-auth.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';
import { LookupRateLimitGuard } from '../numbers/lookup-rate-limit.guard.js';
import {
  ConfirmDto,
  CreateReportDto,
  FraudReportListResponse,
  FraudReportResponse,
  ListQueryDto,
  RegionAggregatesResponse,
  ScamCheckDto,
  ScamCheckResponse,
  UpdateReportDto,
} from './dto/reports.dto.js';
import { ReportsService } from './reports.service.js';

/**
 * Community scam reports. Reports count only after moderator approval; the reporter and
 * what they wrote are never shown to anyone else. Reports are allegations, not proof.
 */
@ApiTags('reports')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post('check')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @UseGuards(LookupRateLimitGuard)
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Scam check for one Ghana number',
    description:
      'Neutral label from counting reports, most recent approval month, dispute status and category proportions (most/some/few, only with 3+ reports). Never returns exact counts, report text, reporters or who uses the number. Shares the per-account lookup limits.',
  })
  @ApiOkResponse({ type: ScamCheckResponse })
  @ApiBadRequestResponse({ type: ErrorResponse, description: 'INVALID_PHONE_NUMBER' })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: 'Lookup limit reached' })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF token missing or invalid' })
  async check(
    @CurrentAuth() auth: AuthContext,
    @Body() body: ScamCheckDto,
  ): Promise<ApiSuccess<ScamCheckResultDto>> {
    return {
      data: await this.reports.check(auth.userId, body.number, body.saveToHistory ?? false),
    };
  }

  @Get('regions')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Counting reports by region',
    description:
      'Uses only the region reporters chose to give, one per reporter, last 12 months. Regions under the threshold are suppressed (reportCount null). Never inferred from number prefixes.',
  })
  @ApiOkResponse({ type: RegionAggregatesResponse })
  async regions(): Promise<ApiSuccess<RegionAggregatesDto>> {
    return { data: await this.reports.regions() };
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Report a number',
    description:
      'Needs a verified email. Phone numbers in the text are removed before storage. One pending report per number; 5 reports per day.',
  })
  @ApiCreatedResponse({ type: FraudReportResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'EMAIL_NOT_VERIFIED or CSRF' })
  @ApiConflictResponse({
    type: ErrorResponse,
    description: 'details.reason PENDING_REPORT_EXISTS, with the existing report',
  })
  @ApiTooManyRequestsResponse({ type: ErrorResponse })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: 'Number key not configured' })
  async create(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Body() body: CreateReportDto,
  ): Promise<ApiSuccess<FraudReportDto>> {
    return { data: await this.reports.create(auth, body, meta) };
  }

  @Get('mine')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Reports you sent, newest first' })
  @ApiOkResponse({ type: FraudReportListResponse })
  async mine(
    @CurrentAuth() auth: AuthContext,
    @Query() query: ListQueryDto,
  ): Promise<ApiSuccess<FraudReportDto[], CursorPageMeta>> {
    const { items, meta } = await this.reports.listMine(
      auth.userId,
      query.limit ?? PAGINATION.defaultLimit,
      query.cursor,
    );
    return { data: items, meta };
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'One of your reports, with its timeline' })
  @ApiOkResponse({ type: FraudReportResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  async get(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ApiSuccess<FraudReportDto>> {
    return { data: await this.reports.get(auth.userId, id) };
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Correct a pending report (not the number)' })
  @ApiOkResponse({ type: FraudReportResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiConflictResponse({ type: ErrorResponse, description: 'Report is no longer pending' })
  async update(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateReportDto,
  ): Promise<ApiSuccess<FraudReportDto>> {
    return { data: await this.reports.update(auth, id, body, meta) };
  }

  @Post(':id/withdraw')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Withdraw one of your reports; its text is deleted' })
  @ApiOkResponse({ type: FraudReportResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiConflictResponse({ type: ErrorResponse, description: 'Already withdrawn' })
  async withdraw(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ConfirmDto,
  ): Promise<ApiSuccess<FraudReportDto>> {
    return { data: await this.reports.withdraw(auth, id, body.confirm, meta) };
  }

  @Post(':id/review-request')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Ask for another review of a not-approved report',
    description: 'Once per report, within 30 days of the decision. Another moderator reviews it.',
  })
  @ApiOkResponse({ type: FraudReportResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiConflictResponse({ type: ErrorResponse })
  async requestReview(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ApiSuccess<FraudReportDto>> {
    return { data: await this.reports.requestReview(auth, id, meta) };
  }
}
