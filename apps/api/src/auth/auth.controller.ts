import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiFoundResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiSecurity,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ERROR_CODES } from '@tracegh/constants';
import type { ApiSuccess, CsrfTokenDto, UserProfileDto } from '@tracegh/types';
import type { Request, Response } from 'express';
import { AppHttpException } from '../common/app-http.exception.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { ErrorResponse } from '../health/health.dto.js';
import type { RequestMeta } from './auth-context.js';
import { AuthService, type IssuedSession } from './auth.service.js';
import {
  clearAuthCookies,
  clearOAuthCookie,
  cookieNames,
  readCookie,
  setAuthCookies,
  setCsrfCookie,
  setOAuthCookie,
} from './cookies.js';
import { CsrfService } from './csrf.service.js';
import { AuthRateLimited } from './decorators/auth-rate-limit.decorator.js';
import { ReqMeta } from './decorators/current-auth.decorator.js';
import { Public } from './decorators/public.decorator.js';
import {
  CsrfTokenResponse,
  LoginDto,
  RefreshResponse,
  RegisterDto,
  UserProfileResponse,
} from './dto/auth.dto.js';
import { GoogleOAuthService, OAUTH_STATE_TTL_MS } from './google/google-oauth.service.js';

/** Thin HTTP layer: validation via DTOs, cookie handling here, logic in AuthService. */
@ApiTags('auth')
@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly google: GoogleOAuthService,
    private readonly csrf: CsrfService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get('csrf')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Issue a CSRF token',
    description:
      'Sets the CSRF cookie and returns the same token. Send it as `x-csrf-token` on every POST/PATCH/DELETE.',
  })
  @ApiOkResponse({ type: CsrfTokenResponse })
  issueCsrf(@Res({ passthrough: true }) res: Response): ApiSuccess<CsrfTokenDto> {
    const csrfToken = this.csrf.issue();
    setCsrfCookie(res, this.config, csrfToken);
    return { data: { csrfToken } };
  }

  @Post('register')
  @AuthRateLimited()
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Register with email and password',
    description:
      'Creates the account and signs in (sets auth cookies). The email stays unverified until email delivery is configured.',
  })
  @ApiCreatedResponse({ type: UserProfileResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF validation failed' })
  @ApiConflictResponse({ type: ErrorResponse })
  @ApiTooManyRequestsResponse({ type: ErrorResponse })
  async register(
    @Body() dto: RegisterDto,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccess<UserProfileDto>> {
    const { profile, session } = await this.auth.register(dto, meta);
    this.applySession(res, session);
    return { data: profile };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @AuthRateLimited()
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Sign in with email and password',
    description: 'Sets HttpOnly access and refresh cookies.',
  })
  @ApiOkResponse({ type: UserProfileResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: 'Invalid email or password' })
  @ApiForbiddenResponse({
    type: ErrorResponse,
    description: 'CSRF validation failed or account suspended',
  })
  @ApiTooManyRequestsResponse({ type: ErrorResponse })
  async login(
    @Body() dto: LoginDto,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccess<UserProfileDto>> {
    const { profile, session } = await this.auth.login(dto, meta);
    this.applySession(res, session);
    return { data: profile };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @AuthRateLimited()
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Rotate the session',
    description:
      'Uses the refresh cookie and issues new access and refresh cookies. Reusing a rotated refresh token revokes the whole sign-in.',
  })
  @ApiOkResponse({ type: RefreshResponse })
  @ApiUnauthorizedResponse({ type: ErrorResponse })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF validation failed' })
  async refresh(
    @Req() req: Request,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccess<{ accessTokenExpiresAt: string }>> {
    try {
      const refreshToken = readCookie(req.cookies, cookieNames(this.config).refresh);
      const session = await this.auth.refresh(refreshToken, meta);
      this.applySession(res, session);
      return { data: { accessTokenExpiresAt: session.accessTokenExpiresAt.toISOString() } };
    } catch (error: unknown) {
      clearAuthCookies(res, this.config);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Sign out',
    description: 'Revokes the current sign-in immediately and clears auth cookies.',
  })
  @ApiNoContentResponse()
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF validation failed' })
  async logout(
    @Req() req: Request,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const names = cookieNames(this.config);
    await this.auth.logout(
      readCookie(req.cookies, names.refresh),
      readCookie(req.cookies, names.access),
      meta,
    );
    clearAuthCookies(res, this.config);
  }

  @Get('google')
  @ApiOperation({
    summary: 'Start Google sign-in',
    description: 'Redirects to Google with state, nonce and PKCE (S256).',
  })
  @ApiFoundResponse({ description: 'Redirect to Google' })
  @ApiServiceUnavailableResponse({
    type: ErrorResponse,
    description: 'Google OAuth credentials are not configured',
  })
  async googleStart(@Res() res: Response): Promise<void> {
    if (!this.google.isConfigured()) {
      throw new AppHttpException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ERROR_CODES.OAUTH_NOT_CONFIGURED,
        'Google sign-in is not configured',
      );
    }
    const { redirectUrl, stateCookie } = await this.google.start();
    setOAuthCookie(res, this.config, stateCookie, OAUTH_STATE_TTL_MS);
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(HttpStatus.FOUND, redirectUrl);
  }

  @Get('google/callback')
  @ApiOperation({
    summary: 'Google sign-in callback',
    description:
      'Validates the OAuth response and redirects to the web app with `?auth=success` or `?auth=error&reason=<code>`.',
  })
  @ApiQuery({ name: 'code', required: false })
  @ApiQuery({ name: 'state', required: false })
  @ApiQuery({ name: 'error', required: false })
  @ApiFoundResponse({ description: 'Redirect to the web app' })
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @ReqMeta() meta: RequestMeta,
    @Res() res: Response,
  ): Promise<void> {
    const stateCookie = readCookie(req.cookies, cookieNames(this.config).oauth);
    clearOAuthCookie(res, this.config);
    res.setHeader('Cache-Control', 'no-store');
    const target = new URL('/', this.config.APP_ORIGIN);

    const result = await this.google.complete(
      { code: asString(code), state: asString(state), error: asString(error) },
      stateCookie,
      meta,
    );
    if (result.kind === 'success') {
      this.applySession(res, await this.auth.issueSession(result.userId, meta));
      target.searchParams.set('auth', 'success');
    } else {
      target.searchParams.set('auth', 'error');
      target.searchParams.set('reason', result.reason);
    }
    res.redirect(HttpStatus.FOUND, target.toString());
  }

  private applySession(res: Response, session: IssuedSession): void {
    setAuthCookies(res, this.config, session);
    // Rotate the CSRF token at every privilege change.
    setCsrfCookie(res, this.config, this.csrf.issue());
  }
}

/** Query values can be arrays when repeated; only single short strings are accepted. */
function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length <= 2048 ? value : undefined;
}
