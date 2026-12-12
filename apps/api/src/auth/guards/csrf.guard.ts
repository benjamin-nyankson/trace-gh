import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { CSRF_HEADER, ERROR_CODES } from '@tracegh/constants';
import { AppHttpException } from '../../common/app-http.exception.js';
import { APP_CONFIG, type AppConfig } from '../../config/env.js';
import { cookieNames, readCookie } from '../cookies.js';
import { CsrfService } from '../csrf.service.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Protects every state-changing request (including login/register, against login CSRF):
 * a present Origin header must be an allowed origin, and the signed double-submit token
 * in the header must match the CSRF cookie.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly allowedOrigins: Set<string>;

  constructor(
    private readonly csrf: CsrfService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {
    this.allowedOrigins = new Set([
      config.APP_ORIGIN,
      ...(config.API_ORIGIN ? [config.API_ORIGIN] : []),
    ]);
  }

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) {
      return true;
    }

    const origin = request.header('origin');
    if (origin !== undefined && !this.allowedOrigins.has(origin)) {
      throw this.denied();
    }

    const cookieToken = readCookie(request.cookies, cookieNames(this.config).csrf);
    if (!this.csrf.isValid(cookieToken, request.header(CSRF_HEADER))) {
      throw this.denied();
    }
    return true;
  }

  private denied(): AppHttpException {
    return new AppHttpException(
      HttpStatus.FORBIDDEN,
      ERROR_CODES.CSRF_INVALID,
      'CSRF validation failed',
    );
  }
}
