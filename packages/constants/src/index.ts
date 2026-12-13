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
  /** Approved on screen 22: audit events are kept 12 months, then purged. */
  auditLogDays: 365,
  /** Expired refresh-session rows are deleted this long after expiry. */
  refreshSessionGraceDays: 1,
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

// ---------------------------------------------------------------- Fraud intelligence (Phase 8)

/** Report categories (approved screen 15). Labels are neutral descriptions, not accusations. */
export const REPORT_CATEGORIES = [
  { code: 'MOBILE_MONEY', label: 'Mobile money scam' },
  { code: 'IMPERSONATION', label: 'Impersonation' },
  { code: 'FAKE_PRIZE', label: 'Fake prize or lottery' },
  { code: 'INVESTMENT', label: 'Investment scam' },
  { code: 'PHISHING', label: 'Phishing SMS or link' },
  { code: 'OTHER', label: 'Other' },
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number]['code'];
export const REPORT_CATEGORY_CODES = REPORT_CATEGORIES.map((c) => c.code) as [
  ReportCategory,
  ...ReportCategory[],
];

export const FRAUD_REPORT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'] as const;
export type FraudReportStatus = (typeof FRAUD_REPORT_STATUSES)[number];

export const DISPUTE_STATUSES = ['OPEN', 'UPHELD', 'DISMISSED'] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

/**
 * Limits accepted on screens 14-16 and 21. Reports count for 12 months after approval;
 * not-approved text is deleted 30 days after review; one re-review request per report.
 */
export const REPORT_LIMITS = {
  descriptionMinLength: 20,
  descriptionMaxLength: 1000,
  decisionReasonMinLength: 10,
  decisionReasonMaxLength: 500,
  disputeStatementMinLength: 20,
  disputeStatementMaxLength: 1000,
  countingMonths: 12,
  rejectedTextDays: 30,
  /** PROPOSED: new reports per account per rolling 24 hours. */
  reportsPerDay: 5,
  /** PROPOSED: new disputes per account per rolling 24 hours. */
  disputesPerDay: 3,
  /** PROPOSED: oldest allowed incident date, in days before submission. */
  incidentMaxAgeDays: 365,
} as const;

/** Replaces phone-number-like runs in report and dispute text before anyone reviews it. */
export const REDACTED_NUMBER_MARKER = '[number removed]';

/** Scam-check category shares (approved screen 14): proportions only with 3+ reports. */
export const CATEGORY_SHARES = ['MOST', 'SOME', 'FEW'] as const;
export type CategoryShare = (typeof CATEGORY_SHARES)[number];

/** Ghana's 16 regions (ISO 3166-2:GH), matching the boundary dataset used by the map. */
export const GHANA_REGIONS = [
  { code: 'GH-AA', name: 'Greater Accra' },
  { code: 'GH-AF', name: 'Ahafo' },
  { code: 'GH-AH', name: 'Ashanti' },
  { code: 'GH-BE', name: 'Bono East' },
  { code: 'GH-BO', name: 'Bono' },
  { code: 'GH-CP', name: 'Central' },
  { code: 'GH-EP', name: 'Eastern' },
  { code: 'GH-NE', name: 'North East' },
  { code: 'GH-NP', name: 'Northern' },
  { code: 'GH-OT', name: 'Oti' },
  { code: 'GH-SV', name: 'Savannah' },
  { code: 'GH-TV', name: 'Volta' },
  { code: 'GH-UE', name: 'Upper East' },
  { code: 'GH-UW', name: 'Upper West' },
  { code: 'GH-WN', name: 'Western North' },
  { code: 'GH-WP', name: 'Western' },
] as const;
export type GhanaRegionCode = (typeof GHANA_REGIONS)[number]['code'];
export const GHANA_REGION_CODES = GHANA_REGIONS.map((r) => r.code) as [
  GhanaRegionCode,
  ...GhanaRegionCode[],
];

/** Fixed notices returned with every scam check so no client can omit them. */
export const SCAM_CHECK_DISCLAIMERS = [
  'Reports are allegations from users, checked by a moderator for policy and obvious errors. They are not proof that the person using this number did anything wrong.',
  'Numbers get recycled and ported. Reports may be about a previous user of this number.',
  'TraceGH never shows who reported a number, what they wrote, or who uses the number now.',
  "No reports doesn't mean safe. Most scams are never reported.",
] as const;

/** In-app notification types (approved screen 17). Payloads never carry coordinates or numbers. */
export const NOTIFICATION_TYPES = [
  'REPORT_REVIEWED',
  'DISPUTE_REVIEWED',
  'SHARE_INVITATION',
  'SHARE_ENDED',
  'SHARE_DECLINED',
  'NEW_SIGN_IN',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Notifications are kept for 30 days (approved screen 17). */
export const NOTIFICATION_RETENTION_DAYS = 30;

/**
 * Synthetic telecom lab (Phase 9). Everything is fictional and generated from a seed on a
 * unitless grid; no real towers, places, coordinates or phone numbers. Limits approved with
 * screen 19 (2026-12-12): 10 scenarios per user, 20 towers and 20 devices each.
 */
export const SIMULATION_LIMITS = {
  maxScenariosPerUser: 10,
  maxTowers: 20,
  maxDevices: 20,
  minTicks: 10,
  maxTicks: 600,
  nameMaxLength: 40,
  seedMax: 2_147_483_647,
  /** The grid is gridSize × gridSize units, not to any real scale. */
  gridSize: 100,
  /** Ticks of movement trail drawn behind each device. */
  trailTicks: 15,
} as const;

export const SIMULATION_TEMPLATES = {
  DENSE_URBAN: {
    label: 'Dense urban',
    description: 'Towers close together. Small uncertainty.',
    towers: 5,
    devices: 4,
    ticks: 120,
  },
  HIGHWAY_CORRIDOR: {
    label: 'Highway corridor',
    description: 'Towers in a line, devices moving along it.',
    towers: 4,
    devices: 3,
    ticks: 120,
  },
  RURAL_SPARSE: {
    label: 'Rural sparse',
    description: 'Towers far apart. Large uncertainty.',
    towers: 2,
    devices: 2,
    ticks: 120,
  },
} as const;
export type SimulationTemplate = keyof typeof SIMULATION_TEMPLATES;
export const SIMULATION_TEMPLATE_CODES = Object.keys(SIMULATION_TEMPLATES) as SimulationTemplate[];

/** Playback speeds offered by the lab controls (ticks per second at 1× is 2). */
export const SIMULATION_SPEEDS = [0.5, 1, 2, 4] as const;
export type SimulationSpeed = (typeof SIMULATION_SPEEDS)[number];
export const SIMULATION_TICKS_PER_SECOND = 2;

/** Shown on every lab screen, map and API response. */
export const SIMULATION_WATERMARK = 'SYNTHETIC SIMULATION';
export const SIMULATION_NOTICE =
  'Fictional towers and devices on a made-up grid. No real network data, places or phone numbers.';
