/**
 * Shared TraceGH API contracts. Types only: safe to import from browser and server.
 * Never import server code into this package.
 */
import type { ErrorCode, ReportSignalLabel, Role } from '@tracegh/constants';

/** Successful JSON response envelope: `{ data, meta? }`. */
export interface ApiSuccess<TData, TMeta = undefined> {
  data: TData;
  meta?: TMeta;
}

/** Error JSON response envelope: `{ code, message, requestId, details? }`. */
export interface ApiError {
  code: ErrorCode;
  message: string;
  requestId: string;
  details?: Record<string, unknown>;
}

/** Cursor pagination metadata (default limit 20, max 100). */
export interface CursorPageMeta {
  nextCursor: string | null;
  limit: number;
}

/** `GET /v1/health`: minimal liveness; reveals no dependency or version details. */
export interface HealthStatusDto {
  status: 'ok';
}

export type DependencyState = 'up' | 'down';

/** `GET /v1/ready`: dependency readiness for deployment health checks. */
export interface ReadinessStatusDto {
  status: 'ready' | 'not_ready';
  checks: {
    database: DependencyState;
  };
}

/** Authenticated user's own profile (`GET /v1/me`). */
export interface UserProfileDto {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  verifiedAt: string | null;
  createdAt: string;
  hasPassword: boolean;
  linkedProviders: string[];
}

/** `GET /v1/auth/csrf`: token to echo in the `x-csrf-token` header. */
export interface CsrfTokenDto {
  csrfToken: string;
}

/** A sign-in session as shown to its owner (`GET /v1/me/sessions`). */
export interface AuthSessionDto {
  id: string;
  createdAt: string;
  expiresAt: string;
  current: boolean;
}

/** Redacted audit event (`GET /v1/admin/audit`): no coordinates, tokens or payloads. */
export interface AuditEventDto {
  id: string;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  outcome: 'SUCCESS' | 'FAILURE' | 'DENIED';
  requestId: string;
  createdAt: string;
}

/** Number type as classified by format metadata; it says nothing about active service. */
export type PhoneNumberType =
  | 'MOBILE'
  | 'FIXED_LINE'
  | 'FIXED_LINE_OR_MOBILE'
  | 'TOLL_FREE'
  | 'PREMIUM_RATE'
  | 'SHARED_COST'
  | 'VOIP'
  | 'PERSONAL_NUMBER'
  | 'PAGER'
  | 'UAN'
  | 'VOICEMAIL'
  | 'UNKNOWN';

/** Original range allocation from a cited, versioned NCA dataset. */
export interface OriginalAllocationDto {
  providerCode: string;
  /** Assignee name exactly as published in the source dataset. */
  providerName: string;
  /** Matched leading digits of the national significant number. */
  prefix: string;
  sourceUrl: string;
  datasetVersion: string;
}

export interface ReportSummaryDto {
  label: ReportSignalLabel;
  /** Approved (moderated) reports only; null when the signal is unavailable. */
  approvedReportCount: number | null;
}

/** `POST /v1/numbers/lookup` result. */
export interface NumberLookupResultDto {
  /** E.164 form of the number the caller submitted. */
  normalized: string;
  nationalFormat: string;
  maskedNumber: string;
  possibleFormat: boolean;
  validFormat: boolean;
  numberType: PhoneNumberType;
  allocationStatus: 'FOUND' | 'UNKNOWN';
  originalProvider: OriginalAllocationDto | null;
  /** Always null: no authorized carrier integration exists. */
  currentProvider: null;
  currentProviderStatus: 'UNAVAILABLE';
  reportSummary: ReportSummaryDto;
  /** Dataset consulted for the allocation; null when no dataset is imported. */
  datasetVersion: string | null;
  savedToHistory: boolean;
  disclaimers: string[];
}

/** `GET /v1/numbers/providers`: allocation metadata (no subscriber data). */
export interface NetworkProviderDto {
  code: string;
  name: string;
  sourceUrl: string;
  prefixes: {
    prefix: string;
    effectiveFrom: string;
    effectiveTo: string | null;
    datasetVersion: string;
  }[];
}

/** `GET /v1/lookups`: the caller's own opt-in history (masked numbers only). */
export interface LookupHistoryItemDto {
  id: string;
  maskedNumber: string;
  originalProvider: string | null;
  createdAt: string;
}
