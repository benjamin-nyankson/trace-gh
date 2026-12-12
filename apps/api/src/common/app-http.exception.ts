import { HttpException } from '@nestjs/common';
import type { ErrorCode } from '@tracegh/constants';

/** HttpException carrying an explicit contract error code and safe details. */
export class AppHttpException extends HttpException {
  constructor(
    status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message, status);
  }
}
