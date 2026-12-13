import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@tracegh/constants';
import type { Request } from 'express';
import { AuditService } from '../../audit/audit.service.js';
import { ROLES_KEY } from '../decorators/roles.decorator.js';

/**
 * Role-based access. Runs after AuthGuard; roles come from the database, never the client.
 * A signed-in caller refused for their role is audited as ACCESS_DENIED (screen 22).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Optional() private readonly audit?: AuditService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) {
      return true;
    }
    const request = context.switchToHttp().getRequest<Request>();
    const auth = request.auth;
    if (!auth || !roles.includes(auth.role)) {
      if (auth && this.audit) {
        // Recorded without blocking; AuditService.record never throws outside a transaction.
        void this.audit.record({
          action: 'ACCESS_DENIED',
          resourceType: 'Route',
          resourceId: context.getClass().name,
          actorId: auth.userId,
          outcome: 'DENIED',
          requestId: request.requestId ?? 'unknown',
        });
      }
      throw new ForbiddenException('Insufficient role');
    }
    return true;
  }
}
