import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { API_VERSION_PREFIX, APP_NAME, CSRF_HEADER, REQUEST_ID_HEADER } from '@tracegh/constants';
import { cookieNames } from './auth/cookies.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { requestIdMiddleware } from './common/request-id.middleware.js';
import { type AppConfig, swaggerIsEnabled } from './config/env.js';
import { SharingIoAdapter } from './sharing/sharing-io.adapter.js';

export const REQUEST_BODY_LIMIT = '100kb';

function noStore(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

/**
 * Applies cross-cutting HTTP configuration. Shared by main.ts and the e2e tests so the
 * tested application matches the deployed one.
 */
export function configureApp(app: NestExpressApplication, config: AppConfig): void {
  app.use(requestIdMiddleware);
  // Every API response is private by default: browsers, proxies and service workers must
  // never store it. Individual routes may not opt out (Phase 11 cache policy).
  app.use(noStore);
  app.use(helmet());
  app.disable('x-powered-by');
  app.set('trust proxy', config.NODE_ENV === 'production' ? 1 : false);
  app.useBodyParser('json', { limit: REQUEST_BODY_LIMIT });
  app.useBodyParser('urlencoded', { limit: REQUEST_BODY_LIMIT, extended: false });
  app.use(cookieParser());

  app.enableCors({
    origin: [config.APP_ORIGIN],
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', CSRF_HEADER, REQUEST_ID_HEADER],
    exposedHeaders: [REQUEST_ID_HEADER],
    maxAge: 600,
  });

  app.setGlobalPrefix(API_VERSION_PREFIX);
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      stopAtFirstError: false,
    }),
  );
  app.useWebSocketAdapter(new SharingIoAdapter(app, config));
  app.enableShutdownHooks();

  if (swaggerIsEnabled(config)) {
    SwaggerModule.setup('docs', app, () => createOpenApiDocument(app, config), {
      jsonDocumentUrl: 'docs-json',
    });
  }
}

export function createOpenApiDocument(
  app: NestExpressApplication,
  config: AppConfig,
): OpenAPIObject {
  const builder = new DocumentBuilder()
    .setTitle(`${APP_NAME} API`)
    .setDescription(
      'TraceGH proof-of-concept API. Success responses use `{ data, meta? }`; errors use `{ code, message, requestId, details? }`. ' +
        'Authentication uses HttpOnly cookies; every POST/PATCH/DELETE requires the `x-csrf-token` header. ' +
        'A phone number is never treated as a location or identity identifier.',
    )
    .setVersion(API_VERSION_PREFIX)
    .addCookieAuth(cookieNames(config).access, { type: 'apiKey', in: 'cookie' }, 'access-cookie')
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: CSRF_HEADER,
        description: 'Token from GET /v1/auth/csrf (must match the CSRF cookie).',
      },
      'csrf',
    );
  if (config.API_ORIGIN) {
    builder.addServer(config.API_ORIGIN);
  }
  return SwaggerModule.createDocument(app, builder.build());
}
