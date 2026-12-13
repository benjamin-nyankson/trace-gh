import type { Role } from '@tracegh/constants';

/** Server-verified identity of the caller. Role always comes from the database. */
export interface AuthContext {
  userId: string;
  role: Role;
  /** Refresh-session family (one sign-in); used for logout and session listing. */
  familyId: string;
}

/** Minimal request metadata passed to services for auditing. */
export interface RequestMeta {
  requestId: string;
  /** Raw User-Agent, used only to derive a coarse label (never stored or logged). */
  userAgent?: string | undefined;
}
