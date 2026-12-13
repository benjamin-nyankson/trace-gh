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
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { ApiSuccess, DeviceDto, DeviceEnrollmentChallengeDto } from '@tracegh/types';
import type { Request, Response } from 'express';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { readCookie } from '../auth/cookies.js';
import { AuthRateLimited } from '../auth/decorators/auth-rate-limit.decorator.js';
import { CurrentAuth, ReqMeta } from '../auth/decorators/current-auth.decorator.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { ErrorResponse } from '../health/health.dto.js';
import { clearDeviceCookie, deviceCookieName, setDeviceCookie } from './device-credential.js';
import { DevicesService } from './devices.service.js';
import {
  DeviceListResponse,
  DeviceResponse,
  EnrollDeviceDto,
  EnrollmentChallengeResponse,
  RedeemEnrollmentCodeDto,
  StartEnrollmentDto,
} from './dto/sharing.dto.js';

/** The caller's own devices only. Enrollment binds an HttpOnly credential to this browser. */
@ApiTags('devices')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@Controller('devices')
export class DevicesController {
  constructor(
    private readonly devices: DevicesService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private cookie(req: Request): string | undefined {
    return readCookie(req.cookies, deviceCookieName(this.config));
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Start enrolling a device: returns a single-use code valid for 10 minutes',
  })
  @ApiCreatedResponse({ type: EnrollmentChallengeResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiConflictResponse({ type: ErrorResponse, description: 'Device limit reached' })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF token missing or invalid' })
  async start(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Req() req: Request,
    @Body() body: StartEnrollmentDto,
  ): Promise<ApiSuccess<DeviceEnrollmentChallengeDto>> {
    return { data: await this.devices.start(auth.userId, body.label, this.cookie(req), meta) };
  }

  @Post('enroll')
  @HttpCode(HttpStatus.OK)
  @AuthRateLimited()
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Enroll this browser with a code from one of your pending devices',
    description:
      'Must be signed in to the same account that created the code. Sets an HttpOnly device credential cookie.',
  })
  @ApiOkResponse({ type: DeviceResponse })
  @ApiBadRequestResponse({ type: ErrorResponse, description: 'ENROLLMENT_CODE_INVALID' })
  @ApiTooManyRequestsResponse({ type: ErrorResponse })
  async redeem(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Body() body: RedeemEnrollmentCodeDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccess<DeviceDto>> {
    const result = await this.devices.enroll(auth.userId, null, body.code, body.label, meta);
    setDeviceCookie(res, this.config, result.cookieValue);
    return { data: result.device };
  }

  @Post(':id/enroll')
  @HttpCode(HttpStatus.OK)
  @AuthRateLimited()
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Enroll this browser as the given pending device' })
  @ApiOkResponse({ type: DeviceResponse })
  @ApiBadRequestResponse({ type: ErrorResponse, description: 'ENROLLMENT_CODE_INVALID' })
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiTooManyRequestsResponse({ type: ErrorResponse })
  async enroll(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: EnrollDeviceDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccess<DeviceDto>> {
    const result = await this.devices.enroll(auth.userId, id, body.code, undefined, meta);
    setDeviceCookie(res, this.config, result.cookieValue);
    return { data: result.device };
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Your devices' })
  @ApiOkResponse({ type: DeviceListResponse })
  async list(
    @CurrentAuth() auth: AuthContext,
    @Req() req: Request,
  ): Promise<ApiSuccess<DeviceDto[]>> {
    return { data: await this.devices.list(auth.userId, this.cookie(req)) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Revoke a device: its credential stops working and its sharing sessions end now',
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponse })
  async revoke(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const result = await this.devices.revoke(auth.userId, id, meta);
    if (result.wasThisDevice(this.cookie(req))) {
      clearDeviceCookie(res, this.config);
    }
  }
}
