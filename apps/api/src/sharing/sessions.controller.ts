import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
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
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { PAGINATION } from '@tracegh/constants';
import type {
  ApiSuccess,
  CursorPageMeta,
  LocationPointDto,
  PointIngestResultDto,
  SessionLocationDto,
  SharingSessionDto,
  TrailSummaryDto,
} from '@tracegh/types';
import type { Request } from 'express';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { readCookie } from '../auth/cookies.js';
import { CurrentAuth, ReqMeta } from '../auth/decorators/current-auth.decorator.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { ErrorResponse } from '../health/health.dto.js';
import { deviceCookieName } from './device-credential.js';
import {
  AcceptInvitationDto,
  CreateSessionDto,
  DeletedPointsResponse,
  GrantConsentDto,
  HistoryQueryDto,
  HistoryResponse,
  LocationPointInputDto,
  PointIngestResponse,
  SessionListResponse,
  SessionLocationResponse,
  SessionResponse,
  TrailSummaryListResponse,
} from './dto/sharing.dto.js';
import { PointsService } from './points.service.js';
import { SessionsService } from './sessions.service.js';

/**
 * Consent-based sharing sessions. Only the owner and the invited viewer can read a session;
 * other accounts (any role) get 404. All responses are `Cache-Control: no-store`.
 */
@ApiTags('sessions')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@Controller('sessions')
export class SessionsController {
  constructor(
    private readonly sessions: SessionsService,
    private readonly points: PointsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Invite someone to view one of your devices (pending until both sides consent)',
  })
  @ApiCreatedResponse({ type: SessionResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'EMAIL_NOT_VERIFIED or CSRF' })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: 'Too many open invitations' })
  async create(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Body() body: CreateSessionDto,
  ): Promise<ApiSuccess<SharingSessionDto>> {
    return {
      data: await this.sessions.create(
        auth,
        {
          deviceId: body.deviceId,
          viewerEmail: body.viewerEmail,
          durationMinutes: body.durationMinutes,
          historyEnabled: body.historyEnabled ?? false,
        },
        meta,
      ),
    };
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Sessions you own or were invited to (open, or ended in the last day)' })
  @ApiOkResponse({ type: SessionListResponse })
  async list(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
  ): Promise<ApiSuccess<SharingSessionDto[]>> {
    return { data: await this.sessions.list(auth, meta) };
  }

  @Get('trails')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Your own sessions from the last retention window, with how many points are kept',
    description: 'Owner only. No coordinates; use GET /sessions/:id/history for the trail.',
  })
  @ApiOkResponse({ type: TrailSummaryListResponse })
  async trails(@CurrentAuth() auth: AuthContext): Promise<ApiSuccess<TrailSummaryDto[]>> {
    return { data: await this.sessions.trails(auth) };
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'One session you participate in' })
  @ApiOkResponse({ type: SessionResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  async get(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ApiSuccess<SharingSessionDto>> {
    return { data: await this.sessions.get(auth, id, meta) };
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Invited viewer accepts the stated scope' })
  @ApiOkResponse({ type: SessionResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiConflictResponse({ type: ErrorResponse, description: 'SESSION_NOT_ACTIVE' })
  async accept(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: AcceptInvitationDto,
  ): Promise<ApiSuccess<SharingSessionDto>> {
    return { data: await this.sessions.accept(auth, id, body.confirmScope, meta) };
  }

  @Post(':id/grant')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Device owner gives explicit consent to share' })
  @ApiOkResponse({ type: SessionResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiConflictResponse({ type: ErrorResponse, description: 'SESSION_NOT_ACTIVE' })
  async grant(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: GrantConsentDto,
  ): Promise<ApiSuccess<SharingSessionDto>> {
    return { data: await this.sessions.grant(auth, id, body.confirm, meta) };
  }

  @Post(':id/revoke')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Stop sharing (owner), or decline / stop viewing (viewer, own access only)',
  })
  @ApiOkResponse({ type: SessionResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  async revoke(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ApiSuccess<SharingSessionDto>> {
    return { data: await this.sessions.revoke(auth, id, meta) };
  }

  @Get(':id/location')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Latest authorised point (null unless the session is active); flagged when stale',
  })
  @ApiOkResponse({ type: SessionLocationResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  async location(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ApiSuccess<SessionLocationDto>> {
    return { data: await this.sessions.location(auth, id, meta) };
  }

  @Get(':id/history')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Opt-in trail (owner until retention; viewer only while active)' })
  @ApiOkResponse({ type: HistoryResponse })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'No history consent' })
  @ApiNotFoundResponse({ type: ErrorResponse })
  async history(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: HistoryQueryDto,
  ): Promise<ApiSuccess<LocationPointDto[], CursorPageMeta>> {
    const { items, meta: page } = await this.sessions.history(
      auth,
      id,
      {
        ...(query.from ? { from: query.from } : {}),
        ...(query.to ? { to: query.to } : {}),
        ...(query.cursor ? { cursor: query.cursor } : {}),
        limit: query.limit ?? PAGINATION.maxLimit,
      },
      meta,
    );
    return { data: items, meta: page };
  }

  @Delete(':id/history')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Delete the kept trail of one of your ended sessions (owner only, permanent)',
  })
  @ApiOkResponse({ type: DeletedPointsResponse })
  @ApiNotFoundResponse({ type: ErrorResponse, description: 'Not your session' })
  @ApiConflictResponse({ type: ErrorResponse, description: 'The session is still open' })
  async deleteHistory(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ApiSuccess<{ deleted: number }>> {
    return { data: await this.sessions.deleteHistory(auth, id, meta) };
  }

  @Post(':id/points')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Send a location fix from the enrolled device (idempotent by clientEventId)',
    description:
      'Requires the device credential cookie of the session’s device and an ACTIVE session. Stale, future-dated and imprecise fixes are rejected.',
  })
  @ApiOkResponse({ type: PointIngestResponse })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'DEVICE_CREDENTIAL_REQUIRED' })
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiConflictResponse({ type: ErrorResponse, description: 'SESSION_NOT_ACTIVE' })
  @ApiUnprocessableEntityResponse({ type: ErrorResponse, description: 'LOCATION_REJECTED' })
  @ApiTooManyRequestsResponse({ type: ErrorResponse })
  async ingest(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: LocationPointInputDto,
    @Req() req: Request,
  ): Promise<ApiSuccess<PointIngestResultDto>> {
    return {
      data: await this.points.ingest(
        auth,
        id,
        readCookie(req.cookies, deviceCookieName(this.config)),
        {
          latitude: body.latitude,
          longitude: body.longitude,
          accuracyM: body.accuracyM,
          capturedAt: new Date(body.capturedAt),
          clientEventId: body.clientEventId,
        },
        meta,
      ),
    };
  }
}
