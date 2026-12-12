import type { DependencyState } from '@tracegh/types';

/** Injection token for the database readiness probe. */
export const DATABASE_HEALTH = Symbol('DATABASE_HEALTH');

/**
 * Readiness probe abstraction. Phase 1 uses a minimal `pg` implementation; the
 * Prisma client introduced with the schema in Phase 2 can implement the same contract.
 */
export interface DatabaseHealth {
  check(): Promise<DependencyState>;
}
