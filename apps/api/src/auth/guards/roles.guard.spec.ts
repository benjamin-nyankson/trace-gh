import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@tracegh/constants';
import { describe, expect, it } from 'vitest';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import { RolesGuard } from './roles.guard.js';

function contextFor(required: Role[] | undefined, role: Role | undefined): ExecutionContext {
  const handler = (): void => undefined;
  if (required) {
    Reflect.defineMetadata(ROLES_KEY, required, handler);
  }
  return {
    getHandler: () => handler,
    getClass: () => RolesGuard,
    switchToHttp: () => ({
      getRequest: () => (role ? { auth: { userId: 'u', familyId: 'f', role } } : {}),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('allows routes without role requirements', () => {
    expect(guard.canActivate(contextFor(undefined, 'USER'))).toBe(true);
  });

  it('allows a matching role', () => {
    expect(guard.canActivate(contextFor(['MODERATOR', 'ADMIN'], 'MODERATOR'))).toBe(true);
  });

  it.each([
    [['ADMIN'], 'USER'],
    [['ADMIN'], 'MODERATOR'],
    [['MODERATOR', 'ADMIN'], 'USER'],
  ] as const)('denies %j for %s', (required, role) => {
    expect(() => guard.canActivate(contextFor([...required], role))).toThrow(ForbiddenException);
  });

  it('denies when unauthenticated', () => {
    expect(() => guard.canActivate(contextFor(['ADMIN'], undefined))).toThrow(ForbiddenException);
  });
});
