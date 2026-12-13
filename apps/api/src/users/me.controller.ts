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
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { ApiSuccess, AuthSessionDto, UserProfileDto } from '@tracegh/types';
import type { Request, Response } from 'express';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { clearAuthCookies, readCookie } from '../auth/cookies.js';
import { CurrentAuth, ReqMeta } from '../auth/decorators/current-auth.decorator.js';
import { UserProfileResponse } from '../auth/dto/auth.dto.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { ErrorResponse } from '../health/health.dto.js';
import { deviceCookieName } from '../sharing/device-credential.js';
import {
  AccountExportResponse,
  AuthSessionListResponse,
  ChangePasswordDto,
  DeleteAccountDto,
  ReauthenticateDto,
  SignedOutCountResponse,
  UpdateProfileDto,
} from './me.dto.js';
import { MeService } from './me.service.js';

@ApiTags('me')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@Controller('me')
export class MeController {
  constructor(
    private readonly me: MeService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Own profile' })
  @ApiOkResponse({ type: UserProfileResponse })
  async profile(@CurrentAuth() auth: AuthContext): Promise<ApiSuccess<UserProfileDto>> {
    return { data: await this.me.profile(auth.userId) };
  }

  @Patch()
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Update your display name and preferences',
    description: 'Email cannot be changed in this version. Sign-in alerts are always on.',
  })
  @ApiOkResponse({ type: UserProfileResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  async update(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UpdateProfileDto,
    @ReqMeta() meta: RequestMeta,
  ): Promise<ApiSuccess<UserProfileDto>> {
    return { data: await this.me.updateProfile(auth, dto, meta) };
  }

  @Post('password')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Change your password',
    description:
      'Signs out your other sign-in sessions and ends shares running on other devices. This session stays signed in.',
  })
  @ApiOkResponse({ type: SignedOutCountResponse })
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: 'Google-only account or invalid password',
  })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'Current password is incorrect' })
  async changePassword(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: ChangePasswordDto,
    @ReqMeta() meta: RequestMeta,
    @Req() req: Request,
  ): Promise<ApiSuccess<{ signedOut: number; sharesEnded: number }>> {
    return {
      data: await this.me.changePassword(
        auth,
        dto.currentPassword,
        dto.newPassword,
        readCookie(req.cookies, deviceCookieName(this.config)),
        meta,
      ),
    };
  }

  @Post('sessions/sign-out-others')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Sign out all your other sessions',
    description: 'Also ends shares running on your other devices.',
  })
  @ApiOkResponse({ type: SignedOutCountResponse })
  async signOutOthers(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Req() req: Request,
  ): Promise<ApiSuccess<{ signedOut: number; sharesEnded: number }>> {
    return {
      data: await this.me.signOutOthers(
        auth,
        readCookie(req.cookies, deviceCookieName(this.config)),
        meta,
      ),
    };
  }

  @Get('sessions')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Own active sign-in sessions' })
  @ApiOkResponse({ type: AuthSessionListResponse })
  async sessions(@CurrentAuth() auth: AuthContext): Promise<ApiSuccess<AuthSessionDto[]>> {
    return { data: await this.me.listSessions(auth) };
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Revoke one of your own sign-in sessions' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponse, description: 'No such session for this account' })
  async revokeSession(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.me.revokeSession(auth, id, meta);
    if (id === auth.familyId) {
      clearAuthCookies(res, this.config);
    }
  }

  @Post('export')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Export your own data',
    description:
      'Requires reauthentication (password, or a recent sign-in for OAuth-only accounts).',
  })
  @ApiOkResponse({ type: AccountExportResponse })
  @ApiForbiddenResponse({
    type: ErrorResponse,
    description: 'Reauthentication required or CSRF failed',
  })
  async export(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: ReauthenticateDto,
    @ReqMeta() meta: RequestMeta,
  ): Promise<ApiSuccess<Record<string, unknown>>> {
    await this.me.reauthenticate(auth, dto.password);
    return { data: await this.me.exportData(auth, meta) };
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Delete your account',
    description:
      'Requires the confirmation phrase and reauthentication. Owned data is deleted; audit, consent and moderation records are pseudonymised.',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiForbiddenResponse({
    type: ErrorResponse,
    description: 'Reauthentication required or CSRF failed',
  })
  async deleteAccount(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: DeleteAccountDto,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.me.reauthenticate(auth, dto.password);
    await this.me.deleteAccount(auth, meta);
    clearAuthCookies(res, this.config);
  }
}
