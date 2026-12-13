/**
 * Framework-free TraceGH constants shared by the web app and the API.
 * Values marked PROPOSED come from IMPLEMENTATION.md and must be reviewed before any real deployment.
 */

export const APP_NAME = 'TraceGH';

/** Version of this constants package's metadata contract. */
export const METADATA_VERSION = '2026-12-12.1';

/** REST API version prefix (without slashes). All routes live under `/v1`. */
export const API_VERSION_PREFIX = 'v1';

/** Storage is always UTC; user-facing display uses Ghana time. */
export const STORAGE_TIME_ZONE = 'UTC';
export const DISPLAY_TIME_ZONE = 'Africa/Accra';

/** ISO 3166-1 alpha-2 region and E.164 country calling code for supported numbers. */
export const SUPPORTED_REGION = 'GH';
export const GHANA_COUNTRY_CALLING_CODE = '233';

export const PAGINATION = {
  defaultLimit: 20,
  maxLimit: 100,
} as const;

/** PROPOSED defaults (IMPLEMENTATION.md §3). Review before real deployment. */
export const PROPOSED_RETENTION_DEFAULTS = {
  sessionDefaultMinutes: 15,
  sessionMaxMinutes: 24 * 60,
  /**
   * Opt-in location history. IMPLEMENTATION.md proposed 24 h; the approved designs
   * (screens 09-11) show trails "kept 7 days", so 7 days is the default. Configurable
   * with RETENTION_HOURS.
   */
  locationHistoryHours: 7 * 24,
  lookupHistoryDays: 7,
  auditLogDays: 30,
} as const;

/** PROPOSED: minimum distinct reports before any regional aggregate is displayed. */
export const PROPOSED_AGGREGATE_SUPPRESSION_MIN = 10;

/** Stable machine-readable error codes used in the `{ code, message, requestId }` envelope. */
export const ERROR_CODES = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  RATE_LIMITED: 'RATE_LIMITED',
  NOT_READY: 'NOT_READY',
  CSRF_INVALID: 'CSRF_INVALID',
  REAUTHENTICATION_REQUIRED: 'REAUTHENTICATION_REQUIRED',
  OAUTH_NOT_CONFIGURED: 'OAUTH_NOT_CONFIGURED',
  INVALID_PHONE_NUMBER: 'INVALID_PHONE_NUMBER',
  ENROLLMENT_CODE_INVALID: 'ENROLLMENT_CODE_INVALID',
  DEVICE_CREDENTIAL_REQUIRED: 'DEVICE_CREDENTIAL_REQUIRED',
  SESSION_NOT_ACTIVE: 'SESSION_NOT_ACTIVE',
  LOCATION_REJECTED: 'LOCATION_REJECTED',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/** Header used to correlate a request across web, API and logs. */
export const REQUEST_ID_HEADER = 'x-request-id';

/** Header carrying the double-submit CSRF token on cookie-authenticated mutations. */
export const CSRF_HEADER = 'x-csrf-token';

export const ROLES = ['USER', 'MODERATOR', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

/** Account field limits shared by web forms and API validation. */
export const ACCOUNT_LIMITS = {
  emailMaxLength: 254,
  passwordMinLength: 12,
  passwordMaxLength: 128,
  displayNameMaxLength: 80,
} as const;

/** Typed confirmation phrase required (with reauthentication) to delete an account. */
export const ACCOUNT_DELETION_CONFIRMATION = 'DELETE MY ACCOUNT';

/**
 * PROPOSED auth lifetimes (review before real deployment).
 * reauthWindowMinutes: how recent an OAuth-only sign-in must be for sensitive actions.
 */
export const PROPOSED_AUTH_DEFAULTS = {
  accessTokenMinutes: 15,
  refreshTokenDays: 7,
  reauthWindowMinutes: 10,
  oauthStateMinutes: 10,
} as const;

/** Reasons appended to the web redirect after Google sign-in (`/?auth=error&reason=`). */
export const OAUTH_RESULT_REASONS = [
  'oauth_denied',
  'oauth_state_invalid',
  'oauth_failed',
  'email_unverified',
  'account_exists',
  'account_suspended',
] as const;
export type OAuthResultReason = (typeof OAUTH_RESULT_REASONS)[number];

/** Ghana (+233) numbering facts from the NCA national numbering plan. */
export const GHANA_NUMBERING = {
  countryCallingCode: '233',
  regionCode: 'GH',
  /** National significant number length (NCA: minimum and maximum 9 digits). */
  nationalSignificantNumberLength: 9,
  /** Longest raw input accepted by the lookup form and API. */
  maxInputLength: 32,
} as const;

/** Why a phone number input was rejected (`details.reason` of INVALID_PHONE_NUMBER). */
export const PHONE_REJECTION_REASONS = ['MALFORMED', 'NOT_GHANA', 'INVALID_LENGTH'] as const;
export type PhoneRejectionReason = (typeof PHONE_REJECTION_REASONS)[number];

/**
 * PROPOSED per-user exact-lookup limits (review before real deployment). Invalid inputs
 * count too, so the limits also bound enumeration attempts.
 */
export const PROPOSED_LOOKUP_RATE_LIMITS = {
  perMinute: 10,
  perDay: 100,
} as const;

/**
 * Neutral community-signal labels derived from APPROVED (moderated) fraud reports only.
 * They are allegations, not proof, and never imply criminal attribution.
 */
export const REPORT_SIGNAL_LABELS = [
  'NO_REPORTS',
  'LIMITED_REPORTS',
  'MULTIPLE_MODERATED_REPORTS',
  'UNAVAILABLE',
] as const;
export type ReportSignalLabel = (typeof REPORT_SIGNAL_LABELS)[number];

/** PROPOSED: approved reports needed for MULTIPLE_MODERATED_REPORTS (1 to n-1 is LIMITED). */
export const PROPOSED_MULTIPLE_REPORTS_THRESHOLD = 3;

/** Fixed disclaimers returned with every lookup so no client can omit them. */
export const LOOKUP_DISCLAIMERS = [
  'Original allocation shows which operator the number range was assigned to in the cited NCA dataset. Numbers can be ported, so it is not the current carrier.',
  'Operator names are shown as published in the source dataset and may have changed since.',
  'The current carrier, subscriber identity and location are not available and are never inferred from the digits.',
  'Report counts include moderated community reports only. They are allegations, not proof.',
] as const;

/** Version of the sharing consent text recorded with every consent record. */
export const SHARING_POLICY_VERSION = '2026-12-13.1';

/** Sharing durations offered in the approved share flow (screen 09), in minutes. */
export const SHARING_DURATION_MINUTES = [15, 60, 240, 480] as const;
export type SharingDurationMinutes = (typeof SHARING_DURATION_MINUTES)[number];

/**
 * PROPOSED sharing defaults (review before real deployment). Owner-approved values:
 * 15-minute invitations (screen 10), 10-minute single-use enrollment codes (screen 12),
 * 2-minute stale threshold (brief, settled here). The rest are proposals.
 */
export const PROPOSED_SHARING_DEFAULTS = {
  invitationMinutes: 15,
  enrollmentCodeMinutes: 10,
  enrollmentCodeMaxAttempts: 5,
  /** A point older than this is never presented as live. */
  staleAfterSeconds: 120,
  /** Points captured longer ago than this are rejected at ingestion. */
  maxPointAgeSeconds: 120,
  /** Allowed client clock lead before a capture time counts as "in the future". */
  maxClockSkewSeconds: 30,
  /** Fixes less precise than this are rejected (not useful, likely IP-based). */
  maxAccuracyM: 5000,
  /** Browser upload throttle (IMPLEMENTATION.md proposes 5-15 s). */
  clientUploadIntervalSeconds: 10,
  /** Server floor between accepted points per session. */
  serverMinPointIntervalSeconds: 5,
  maxPendingInvitations: 5,
  maxActiveDevices: 10,
  cleanupIntervalSeconds: 60,
} as const;

export const DEVICE_LIMITS = {
  labelMaxLength: 40,
  /** Enrollment codes: 6 characters from an unambiguous alphabet (no 0/O, 1/I/L). */
  codeLength: 6,
  codeAlphabet: '23456789ABCDEFGHJKMNPQRSTUVWXYZ',
} as const;

/** Lost-device incident limits (PROPOSED). Notes are private to the owner. */
export const LOST_DEVICE_LIMITS = {
  notesMaxLength: 1000,
  resolutionNoteMaxLength: 200,
} as const;

export const LOST_DEVICE_STATUSES = ['OPEN', 'RESOLVED'] as const;
export type LostDeviceStatus = (typeof LOST_DEVICE_STATUSES)[number];

/**
 * Official device-maker recovery services shown on the lost-device screen. TraceGH itself
 * cannot locate, lock or erase a device.
 */
export const OFFICIAL_RECOVERY_SERVICES = [
  {
    id: 'google',
    name: 'Google Find My Device',
    covers: 'Android phones and tablets',
    url: 'https://www.google.com/android/find',
  },
  {
    id: 'apple',
    name: 'Apple Find My',
    covers: 'iPhone, iPad and Mac',
    url: 'https://www.icloud.com/find',
  },
  {
    id: 'microsoft',
    name: 'Microsoft Find my device',
    covers: 'Windows laptops',
    url: 'https://account.microsoft.com/devices',
  },
] as const;

export const SESSION_END_REASONS = [
  'OWNER_STOPPED',
  'VIEWER_LEFT',
  'DECLINED',
  'EXPIRED',
  'INVITATION_EXPIRED',
  'DEVICE_REVOKED',
] as const;
export type SessionEndReason = (typeof SESSION_END_REASONS)[number];

export const SHARING_SESSION_STATUSES = ['PENDING', 'ACTIVE', 'REVOKED', 'EXPIRED'] as const;
export type SharingSessionStatus = (typeof SHARING_SESSION_STATUSES)[number];

/** Socket.IO contract (IMPLEMENTATION.md WebSocket contract). */
export const SHARING_SOCKET = {
  namespace: '/sharing',
  path: '/socket.io',
  events: {
    subscribe: 'session:subscribe',
    unsubscribe: 'session:unsubscribe',
    location: 'session:location',
    ended: 'session:ended',
    status: 'session:status',
  },
} as const;

/** Reasons a point is rejected at ingestion (`LOCATION_REJECTED` details.reason). */
export const LOCATION_REJECTION_REASONS = ['STALE', 'FUTURE', 'INACCURATE'] as const;
export type LocationRejectionReason = (typeof LOCATION_REJECTION_REASONS)[number];
