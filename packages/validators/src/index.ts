/**
 * Shared, pure TraceGH validators. Safe for browser and server.
 */
import { ACCOUNT_LIMITS, PAGINATION } from '@tracegh/constants';
import { z } from 'zod';

/** Cursor pagination query: `limit` defaults to 20 and is capped at 100. */
export const cursorPaginationSchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(PAGINATION.maxLimit).default(PAGINATION.defaultLimit),
});

export type CursorPaginationInput = z.infer<typeof cursorPaginationSchema>;

/**
 * Client-supplied request IDs are accepted only if they are short and limited to a
 * safe character set, so they cannot be used for log injection.
 */
export const requestIdSchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/^[A-Za-z0-9._-]+$/);

export function isSafeRequestId(value: unknown): value is string {
  return requestIdSchema.safeParse(value).success;
}

/** Emails are compared and stored trimmed and lower-cased. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const emailSchema = z
  .string()
  .trim()
  .max(ACCOUNT_LIMITS.emailMaxLength)
  .pipe(z.email())
  .transform(normalizeEmail);

/** Length-based policy (NIST SP 800-63B style); no composition rules. */
export const passwordSchema = z
  .string()
  .min(ACCOUNT_LIMITS.passwordMinLength)
  .max(ACCOUNT_LIMITS.passwordMaxLength);

export const displayNameSchema = z.string().trim().min(1).max(ACCOUNT_LIMITS.displayNameMaxLength);

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(ACCOUNT_LIMITS.passwordMaxLength),
});
export type LoginInput = z.infer<typeof loginSchema>;

export * from './phone.js';
export * from './reports.js';
export * from './sharing.js';
export * from './simulation.js';
export * from './user-agent.js';
