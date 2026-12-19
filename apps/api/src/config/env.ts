import {
  PROPOSED_LOOKUP_RATE_LIMITS,
  PROPOSED_RETENTION_DEFAULTS,
  PROPOSED_SHARING_DEFAULTS,
} from '@tracegh/constants';
import { z } from 'zod';

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

const origin = z
  .url()
  .refine((value) => new URL(value).origin === value.replace(/\/$/, ''), {
    error: 'Must be an origin (scheme://host[:port]) without a path',
  })
  .transform((value) => new URL(value).origin);

const postgresUrl = z.string().refine(
  (value) => {
    try {
      const protocol = new URL(value).protocol;
      return protocol === 'postgresql:' || protocol === 'postgres:';
    } catch {
      return false;
    }
  },
  { error: 'Must be a postgresql:// connection URL' },
);

/** Secrets must be long random values (e.g. 48 random bytes, base64url). */
const secret = z.string().min(32, { error: 'Must be at least 32 characters' });

/** Empty strings in .env files mean "not configured". */
const optionalString = z
  .string()
  .optional()
  .transform((value) => (value === undefined || value.trim() === '' ? undefined : value.trim()));

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
    APP_ORIGIN: origin,
    API_ORIGIN: origin.optional(),
    DATABASE_URL: postgresUrl,
    DATABASE_HEALTH_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(2000),
    // How long a query waits for a pooled connection. Kept apart from the readiness timeout:
    // a burst of parallel queries (such as the account export) must not fail as fast as a probe.
    DATABASE_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(10_000),
    /** API docs at /docs. Unset: on locally, off in production (the docs map every route). */
    SWAGGER_ENABLED: booleanString.optional(),

    JWT_SECRET: secret,
    REFRESH_SECRET: secret,
    NUMBER_HMAC_KEY: optionalString.pipe(secret.optional()),
    ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    REAUTH_WINDOW_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
    /** General per-IP request limit for every HTTP route. */
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(10_000).default(300),
    AUTH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(10_000).default(10),
    COOKIE_SECURE: booleanString.optional(),
    LOOKUP_RATE_LIMIT_PER_MINUTE: z.coerce
      .number()
      .int()
      .min(1)
      .max(1000)
      .default(PROPOSED_LOOKUP_RATE_LIMITS.perMinute),
    LOOKUP_RATE_LIMIT_PER_DAY: z.coerce
      .number()
      .int()
      .min(1)
      .max(100_000)
      .default(PROPOSED_LOOKUP_RATE_LIMITS.perDay),

    /** Longest sharing session allowed (the database caps sessions at 24 hours). */
    SESSION_MAX_MINUTES: z.coerce
      .number()
      .int()
      .min(15)
      .max(PROPOSED_RETENTION_DEFAULTS.sessionMaxMinutes)
      .default(480),
    /** Opt-in location history retention, in hours. */
    RETENTION_HOURS: z.coerce
      .number()
      .int()
      .min(1)
      .max(30 * 24)
      .default(PROPOSED_RETENTION_DEFAULTS.locationHistoryHours),
    /** Sharing expiry/cleanup sweep interval; 0 disables the timer (tests run it directly). */
    SHARING_CLEANUP_INTERVAL_SECONDS: z.coerce
      .number()
      .int()
      .min(0)
      .max(3600)
      .default(PROPOSED_SHARING_DEFAULTS.cleanupIntervalSeconds),
    /** Report-text and notification retention sweep interval; 0 disables the timer. */
    REPORTS_CLEANUP_INTERVAL_SECONDS: z.coerce.number().int().min(0).max(86_400).default(3600),
    /** Minimum seconds between accepted points per session. */
    SHARING_MIN_POINT_INTERVAL_SECONDS: z.coerce
      .number()
      .int()
      .min(0)
      .max(300)
      .default(PROPOSED_SHARING_DEFAULTS.serverMinPointIntervalSeconds),

    GOOGLE_CLIENT_ID: optionalString,
    GOOGLE_CLIENT_SECRET: optionalString,
    GOOGLE_CALLBACK_URL: optionalString.pipe(z.url().optional()),
  })
  .superRefine((env, ctx) => {
    if (env.JWT_SECRET === env.REFRESH_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['REFRESH_SECRET'],
        message: 'Must differ from JWT_SECRET',
      });
    }
    if (env.NUMBER_HMAC_KEY && [env.JWT_SECRET, env.REFRESH_SECRET].includes(env.NUMBER_HMAC_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['NUMBER_HMAC_KEY'],
        message: 'Must differ from JWT_SECRET and REFRESH_SECRET',
      });
    }
    const google = [env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_CALLBACK_URL];
    if (google.some(Boolean) && !google.every(Boolean)) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_CLIENT_ID'],
        message:
          'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_CALLBACK_URL must be set together',
      });
    }
    // Secure cookies and the OAuth redirect need HTTPS in production. Plain http is allowed
    // only on this machine (localhost/127.0.0.1), which browsers treat as secure: that is
    // the local Docker release, whose traffic never leaves the computer.
    for (const key of ['APP_ORIGIN', 'API_ORIGIN', 'GOOGLE_CALLBACK_URL'] as const) {
      const value = env[key];
      if (env.NODE_ENV === 'production' && value && !isHttpsOrLoopback(value)) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: 'Must use https:// in production (http only for localhost)',
        });
      }
    }
    if (env.NODE_ENV === 'production' && env.COOKIE_SECURE === false) {
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SECURE'],
        message: 'Must not be false in production',
      });
    }
  });

export type AppConfig = z.infer<typeof envSchema>;

export const APP_CONFIG = Symbol('APP_CONFIG');

/**
 * Validates environment variables. Error output lists variable names and issues only,
 * never values, so connection strings and secrets cannot leak into logs.
 */
export function parseConfig(env: NodeJS.ProcessEnv): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid API environment configuration: ${issues}`);
  }
  return result.data;
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** True for https URLs, and for http URLs that point at this machine. */
export function isHttpsOrLoopback(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname))
    );
  } catch {
    return false;
  }
}

/** API docs default to on locally and off in production. */
export function swaggerIsEnabled(config: AppConfig): boolean {
  return config.SWAGGER_ENABLED ?? config.NODE_ENV !== 'production';
}

/** Secure cookies default to on in production and off for local http development. */
export function cookiesAreSecure(config: AppConfig): boolean {
  return config.COOKIE_SECURE ?? config.NODE_ENV === 'production';
}

export function googleOAuthConfigured(config: AppConfig): boolean {
  return Boolean(
    config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET && config.GOOGLE_CALLBACK_URL,
  );
}
