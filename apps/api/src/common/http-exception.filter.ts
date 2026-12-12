import { randomUUID } from 'node:crypto';
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ERROR_CODES, type ErrorCode } from '@tracegh/constants';
import type { ApiError } from '@tracegh/types';
import { AppHttpException } from './app-http.exception.js';

const STATUS_CODE_MAP: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ERROR_CODES.VALIDATION_FAILED,
  [HttpStatus.UNAUTHORIZED]: ERROR_CODES.UNAUTHENTICATED,
  [HttpStatus.FORBIDDEN]: ERROR_CODES.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ERROR_CODES.NOT_FOUND,
  [HttpStatus.CONFLICT]: ERROR_CODES.CONFLICT,
  [HttpStatus.PAYLOAD_TOO_LARGE]: ERROR_CODES.PAYLOAD_TOO_LARGE,
  [HttpStatus.TOO_MANY_REQUESTS]: ERROR_CODES.RATE_LIMITED,
  [HttpStatus.SERVICE_UNAVAILABLE]: ERROR_CODES.NOT_READY,
};

const BAD_REQUEST: number = HttpStatus.BAD_REQUEST;

const SAFE_MESSAGES: Partial<Record<ErrorCode, string>> = {
  [ERROR_CODES.NOT_FOUND]: 'Resource not found',
  [ERROR_CODES.PAYLOAD_TOO_LARGE]: 'Request body too large',
  [ERROR_CODES.RATE_LIMITED]: 'Too many requests, try again later',
  [ERROR_CODES.INTERNAL_ERROR]: 'Internal server error',
};

/** ValidationPipe reports constraint messages as `{ message: string[] }`. */
function extractValidationMessages(payload: string | object): string[] | undefined {
  if (typeof payload === 'object' && 'message' in payload) {
    const { message } = payload;
    if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
      return message;
    }
  }
  return undefined;
}

/** Errors raised by Express middleware (e.g. body-parser) carry a numeric status. */
function readStatus(exception: unknown): number | undefined {
  if (typeof exception === 'object' && exception !== null) {
    const { status, statusCode } = exception as { status?: unknown; statusCode?: unknown };
    const candidate = status ?? statusCode;
    if (typeof candidate === 'number' && candidate >= 400 && candidate < 600) {
      return candidate;
    }
  }
  return undefined;
}

/**
 * Converts every error into the `{ code, message, requestId, details? }` contract.
 * Unexpected errors are logged by name and request ID only (no bodies, headers or
 * stack traces containing user data) and are returned as a generic 500.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const requestId = request.requestId ?? randomUUID();

    const { status, body } = this.toErrorBody(exception, requestId);

    if (status >= 500 && !(exception instanceof AppHttpException)) {
      const name = exception instanceof Error ? exception.name : typeof exception;
      this.logger.error(`Unhandled ${name} for request ${requestId}`);
    }

    response.status(status).json(body);
  }

  private toErrorBody(exception: unknown, requestId: string): { status: number; body: ApiError } {
    if (exception instanceof AppHttpException) {
      return {
        status: exception.getStatus(),
        body: {
          code: exception.code,
          message: exception.message,
          requestId,
          ...(exception.details ? { details: exception.details } : {}),
        },
      };
    }

    const isHttp = exception instanceof HttpException;
    const status = isHttp ? exception.getStatus() : (readStatus(exception) ?? 500);
    const code =
      STATUS_CODE_MAP[status] ??
      (status >= 500 ? ERROR_CODES.INTERNAL_ERROR : ERROR_CODES.VALIDATION_FAILED);

    if (status === BAD_REQUEST) {
      const errors = isHttp ? extractValidationMessages(exception.getResponse()) : undefined;
      return {
        status,
        body: {
          code,
          message: isHttp ? 'Request validation failed' : 'Malformed request',
          requestId,
          ...(errors ? { details: { errors } } : {}),
        },
      };
    }

    // Only HttpException messages below 500 are authored by us and safe to echo.
    const message =
      SAFE_MESSAGES[code] ?? (isHttp && status < 500 ? exception.message : 'Request failed');
    return { status, body: { code, message, requestId } };
  }
}
