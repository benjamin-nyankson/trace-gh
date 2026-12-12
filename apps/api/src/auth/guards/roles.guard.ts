import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@tracegh/constants';
import type { Request } from 'express';
import { ROLES_KEY } from '../decorators/roles.decorator.js';

/** Role-based access. Runs after AuthGuard; roles come from the database, never the client. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) {
      return true;
    }
    const auth = context.switchToHttp().getRequest<Request>().auth;
    if (!auth || !roles.includes(auth.role)) {
      throw new ForbiddenException('Insufficient role');
    }
    return true;
  }
}
