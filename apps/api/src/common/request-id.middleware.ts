import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { REQUEST_ID_HEADER } from '@tracegh/constants';
import { isSafeRequestId } from '@tracegh/validators';

/**
 * Assigns each request a correlation ID. A client-supplied ID is reused only if it
 * passes the shared safe-format validator; otherwise a fresh UUID is generated.
 * Registered with app.use() so it runs before body parsing and error handling.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header(REQUEST_ID_HEADER);
  const requestId = isSafeRequestId(incoming) ? incoming : randomUUID();
  req.requestId = requestId;
  res.setHeader(REQUEST_ID_HEADER, requestId);
  next();
}
