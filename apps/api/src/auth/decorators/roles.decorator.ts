import { SetMetadata } from '@nestjs/common';
import type { Role } from '@tracegh/constants';

export const ROLES_KEY = 'tracegh:roles';

/** Restricts a route to the given roles (role is always read from the database). */
export const Roles = (...roles: Role[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
