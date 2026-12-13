/**
 * Shared TraceGH API contracts. Types only: safe to import from browser and server.
 * Never import server code into this package.
 */
import type {
  CategoryShare,
  DisputeStatus,
  ErrorCode,
  FraudReportStatus,
  GhanaRegionCode,
  NotificationType,
  ReportCategory,
  ReportSignalLabel,
  Role,
  SessionEndReason,
  SharingSessionStatus,
} from '@tracegh/constants';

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
  preferences: UserPreferencesDto;
}

/** Account preferences (screen 18). Privacy defaults start off; sign-in alerts are always on. */
export interface UserPreferencesDto {
  /** New shares start with "Live + history" instead of "Live only". */
  historyByDefault: boolean;
  /** Lookups and scam checks start with "Save to history" ticked. */
  saveLookupsByDefault: boolean;
  /** In-app notifications when a moderator reviews your report or dispute. */
  notifyReviews: boolean;
  /** In-app notifications for invitations, declines and shares ending. */
  notifySharing: boolean;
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
  /** Coarse browser and OS, such as "Chrome on Windows"; null for sessions started earlier. */
  platformLabel: string | null;
}

/** Redacted audit event (`GET /v1/admin/audit`): no coordinates, tokens or payloads. */
export interface AuditEventDto {
  id: string;
  /** Short masked actor reference (`usr_…3f9a`); null when no account was involved. */
  actorRef: string | null;
  /** Actor's current role; null when there is no actor (failed sign-in or deleted account). */
  actorRole: Role | null;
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

/**
 * Neutral community signal from counting reports: approved by a moderator in the last 12
 * months and not set aside by an upheld dispute. Exact counts are never returned.
 */
export interface ReportSummaryDto {
  label: ReportSignalLabel;
  /** Someone who says they use the number asked moderators to look again; null if unavailable. */
  disputeUnderReview: boolean | null;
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
  /** LOOKUP from Phone Lookup, SCAM_CHECK from Scam checker. */
  kind: 'LOOKUP' | 'SCAM_CHECK';
  maskedNumber: string;
  originalProvider: string | null;
  /** Signal label at the time of the check. */
  reportLabel: ReportSignalLabel | null;
  createdAt: string;
}

/** `GET /v1/devices`: one of the caller's own devices. No hardware identifiers exist. */
export interface DeviceDto {
  id: string;
  label: string;
  /** PENDING: waiting for its one-time code; ENROLLED: can share; REVOKED: can never share again. */
  status: 'PENDING' | 'ENROLLED' | 'REVOKED';
  /** True when this browser holds the device's credential. */
  isThisDevice: boolean;
  /** Coarse browser and OS, such as "Chrome on Android", derived once at enrollment. */
  platformLabel: string | null;
  enrolledAt: string | null;
  /** Last time this device opened TraceGH or sent a point. */
  lastSeenAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  /** Sharing sessions from this device that are waiting or active. */
  openSessionCount: number;
  /** Names of viewers who accepted an active session from this device. */
  sharingWith: string[];
}

/** Why there is, or is not, a last recorded point for a device. */
export type LastPointState = 'AVAILABLE' | 'NONE' | 'EXPIRED';

/**
 * `GET /v1/devices/:id/recovery`: what TraceGH last recorded for one of your own devices.
 * Never a live position: only points this device sent while sharing, and still retained.
 */
export interface DeviceRecoveryDto {
  device: DeviceDto;
  lastPoint: {
    state: LastPointState;
    /** Present only when state is AVAILABLE. */
    point: LocationPointDto | null;
    /** AVAILABLE: when the point will be deleted. */
    keptUntil: string | null;
    /** EXPIRED: when the last kept point passed the retention limit. */
    removedAt: string | null;
    /** True when the point comes from a session that is still open. */
    fromOpenSession: boolean;
  };
  retentionHours: number;
}

export interface LostDeviceTimelineEntryDto {
  type: 'LAST_POINT' | 'LAST_SEEN' | 'OPENED' | 'RESOLVED';
  at: string;
  /** RESOLVED: the owner's short resolution note. */
  note: string | null;
}

/** A lost-device incident. Private to the device owner. */
export interface LostDeviceIncidentDto {
  id: string;
  status: 'OPEN' | 'RESOLVED';
  device: { id: string; label: string; platformLabel: string | null; revoked: boolean };
  notes: string | null;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  timeline: LostDeviceTimelineEntryDto[];
}

/**
 * `POST /v1/lost-devices/:id/export`: a document for the owner to save or print. Location is
 * left out unless the owner asks for it, and only while the point is still retained.
 */
export interface LostDeviceExportDto {
  generatedAt: string;
  timeZone: 'Africa/Accra';
  incident: LostDeviceIncidentDto;
  lastLocation: LocationPointDto | null;
  locationIncluded: boolean;
  disclaimer: string;
}

/** `POST /v1/devices`: the device plus its one-time enrollment code (shown once). */
export interface DeviceEnrollmentChallengeDto {
  device: DeviceDto;
  code: string;
  codeExpiresAt: string;
}

/** The other person in a session, as the caller is allowed to see them. */
export interface SharingParticipantDto {
  /** Owner: always shown to the viewer. Viewer: only after they accept. */
  displayName: string | null;
  /** Masked (am•••@example.com) except the email the owner typed, shown back to the owner. */
  email: string;
}

/** A sharing session as seen by one participant. */
export interface SharingSessionDto {
  id: string;
  role: 'OWNER' | 'VIEWER';
  status: SharingSessionStatus;
  /** Owner consent recorded (POST /sessions/:id/grant). */
  ownerConsented: boolean;
  /** Viewer accepted (POST /sessions/:id/accept). */
  viewerAccepted: boolean;
  historyEnabled: boolean;
  device: { id: string; label: string };
  owner: SharingParticipantDto;
  viewer: SharingParticipantDto;
  createdAt: string;
  inviteExpiresAt: string;
  expiresAt: string;
  endedAt: string | null;
  endReason: SessionEndReason | null;
}

/**
 * `GET /v1/sessions/trails`: the caller's own sessions in the retention window, with what is
 * still kept. Never includes coordinates; the trail itself comes from `/sessions/:id/history`.
 */
export interface TrailSummaryDto {
  session: SharingSessionDto;
  pointCount: number;
  firstPointAt: string | null;
  lastPointAt: string | null;
  /** When the newest kept point will be deleted; null when nothing is kept. */
  keptUntil: string | null;
}

/** A location point a participant is authorised to see. */
export interface LocationPointDto {
  latitude: number;
  longitude: number;
  accuracyM: number;
  capturedAt: string;
  receivedAt: string;
}

/** `GET /v1/sessions/:id/location`. */
export interface SessionLocationDto {
  sessionId: string;
  status: SharingSessionStatus;
  point: LocationPointDto | null;
  /** True when the latest point is older than the stale threshold: never show it as live. */
  stale: boolean;
  staleAfterSeconds: number;
}

/** `POST /v1/sessions/:id/points`. */
export interface PointIngestResultDto {
  status: 'ACCEPTED' | 'DUPLICATE' | 'OUT_OF_ORDER';
  receivedAt: string;
}

/** Socket `session:location`. */
export interface SessionLocationEvent extends LocationPointDto {
  sessionId: string;
}

/** Socket `session:ended`. */
export interface SessionEndedEvent {
  sessionId: string;
  reason: SessionEndReason;
}

/** Socket `session:status`. */
export interface SessionStatusEvent {
  sessionId: string;
  status: SharingSessionStatus;
  ownerConsented: boolean;
  viewerAccepted: boolean;
}

/** Acknowledgement of `session:subscribe`. */
export type SessionSubscribeAck =
  | { ok: true; status: SharingSessionStatus; latest: LocationPointDto | null; stale: boolean }
  | { ok: false; code: ErrorCode };

// ---------------------------------------------------------------- Fraud intelligence

export interface ScamCheckCategoryDto {
  category: ReportCategory;
  /** Proportion bucket; null when there are fewer than 3 counting reports. */
  share: CategoryShare | null;
}

/** `POST /v1/reports/check`: what moderated reports say about one number. No text, no reporters. */
export interface ScamCheckResultDto {
  maskedNumber: string;
  nationalFormat: string;
  label: ReportSignalLabel;
  /** Month of the most recent counting approval (YYYY-MM, Africa/Accra), or null. */
  mostRecentApprovedMonth: string | null;
  disputeUnderReview: boolean;
  categories: ScamCheckCategoryDto[];
  savedToHistory: boolean;
  disclaimers: string[];
}

export interface ReportTimelineEntryDto {
  type: 'SUBMITTED' | 'CORRECTED' | 'REVIEWED' | 'REREVIEW_REQUESTED' | 'WITHDRAWN' | 'SET_ASIDE';
  at: string;
  /** APPROVE or REJECT for REVIEWED entries. */
  decision: 'APPROVE' | 'REJECT' | null;
  /** Moderator's reason, shown to the reporter only for REJECT. */
  reason: string | null;
}

/** A report as its own reporter sees it. Raw numbers are never stored, so only the mask exists. */
export interface FraudReportDto {
  id: string;
  reference: string;
  maskedNumber: string;
  category: ReportCategory;
  /** Null after withdrawal, or 30 days after a not-approved review. */
  description: string | null;
  incidentAt: string | null;
  regionCode: GhanaRegionCode | null;
  status: FraudReportStatus;
  /** Approved, within 12 months and not set aside by an upheld dispute. */
  counting: boolean;
  redactedNumberCount: number;
  canCorrect: boolean;
  canWithdraw: boolean;
  canRequestReview: boolean;
  createdAt: string;
  timeline: ReportTimelineEntryDto[];
}

export interface DisputeDto {
  id: string;
  reference: string;
  maskedNumber: string;
  status: DisputeStatus;
  statement: string;
  reportCount: number;
  /** Moderator's reason once decided. */
  decisionReason: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface RegionAggregateDto {
  regionCode: GhanaRegionCode;
  name: string;
  /** Null when fewer than the threshold of distinct reporters gave this region. */
  reportCount: number | null;
  suppressed: boolean;
}

/** `GET /v1/reports/regions`: counting reports by voluntarily given region, small totals hidden. */
export interface RegionAggregatesDto {
  threshold: number;
  windowMonths: number;
  regions: RegionAggregateDto[];
}

export interface ModerationSummaryDto {
  pendingReports: number;
  waitingOverThreeDays: number;
  openDisputes: number;
}

export interface ModerationQueueItemDto {
  id: string;
  reference: string;
  maskedNumber: string;
  category: ReportCategory;
  submittedAt: string;
  reReview: boolean;
}

/** One pending report for a moderator. The reporter is never identified. */
export interface ModerationReportDto extends ModerationQueueItemDto {
  description: string;
  incidentAt: string | null;
  regionCode: GhanaRegionCode | null;
  redactedNumberCount: number;
  /** Earlier decision and reason when the reporter asked for another review. */
  previousReview: { decision: 'APPROVE' | 'REJECT'; reason: string; at: string } | null;
  numberContext: {
    label: ReportSignalLabel;
    pendingReports: number;
    openDisputes: number;
  };
}

export interface ModerationDisputeItemDto {
  id: string;
  reference: string;
  maskedNumber: string;
  openedAt: string;
  reportCount: number;
  categories: ReportCategory[];
}

/** One open dispute for a moderator. The person who disputed is never identified. */
export interface ModerationDisputeDto extends ModerationDisputeItemDto {
  statement: string;
  reports: { reference: string; category: ReportCategory; approvedMonth: string | null }[];
}

export type NotificationPayloadDto =
  | { type: 'REPORT_REVIEWED'; reportId: string; reference: string; decision: 'APPROVE' | 'REJECT' }
  | {
      type: 'DISPUTE_REVIEWED';
      disputeId: string;
      reference: string;
      decision: 'UPHOLD' | 'DISMISS';
    }
  | {
      type: 'SHARE_INVITATION';
      sessionId: string;
      ownerName: string;
      durationMinutes: number;
      historyEnabled: boolean;
      inviteExpiresAt: string;
    }
  | {
      type: 'SHARE_ENDED';
      sessionId: string;
      reason: SessionEndReason;
      /** The other person's name, when you are allowed to know it. */
      otherName: string | null;
      /** Your device's name; only in the owner's notification. */
      deviceLabel: string | null;
      role: 'OWNER' | 'VIEWER';
    }
  | { type: 'SHARE_DECLINED'; sessionId: string }
  | { type: 'NEW_SIGN_IN'; platformLabel: string | null; method: 'PASSWORD' | 'GOOGLE' };

export interface NotificationDto {
  id: string;
  type: NotificationType;
  payload: NotificationPayloadDto;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPageMeta extends CursorPageMeta {
  unreadCount: number;
}

/** Synthetic telecom lab (Phase 9). Grid units only; never real coordinates. */
export type SimulationTemplateCode = 'DENSE_URBAN' | 'HIGHWAY_CORRIDOR' | 'RURAL_SPARSE';

export interface SimulationScenarioSummaryDto {
  id: string;
  name: string;
  template: SimulationTemplateCode;
  seed: number;
  towerCount: number;
  deviceCount: number;
  ticks: number;
  /** Always true: lab data is fictional. */
  synthetic: true;
  watermark: string;
  createdAt: string;
}

export interface SimulationTowerDto {
  label: string;
  x: number;
  y: number;
  radius: number;
}

export interface SimulationDeviceDto {
  label: string;
  waypoints: { x: number; y: number }[];
}

export interface SimulationScenarioDto extends SimulationScenarioSummaryDto {
  gridSize: number;
  towers: SimulationTowerDto[];
  devices: SimulationDeviceDto[];
}

export interface SimulationListMeta {
  limit: number;
  remaining: number;
}

// ---------------------------------------------------------------- Dashboard (Phase 10)

/** Count of the caller's items with a short breakdown; every figure comes from their own data. */
export interface DashboardKpisDto {
  /** Lookups and scam checks in the last 7 days, and the 7 days before (counts only). */
  lookups7d: number;
  lookupsPrev7d: number;
  /** Masked entries in the opt-in lookup history (kept 7 days). */
  savedHistory: number;
  enrolledDevices: number;
  /** Most recent lastSeenAt across enrolled devices. */
  devicesLastSeenAt: string | null;
  /** Active sessions where the caller shares (owner) or views (viewer). */
  sharing: number;
  viewing: number;
  reportsPending: number;
  reportsApproved: number;
  unreadNotifications: number;
}

export interface DashboardActivityDto {
  type: 'LOOKUP' | 'SCAM_CHECK' | 'REPORT_SUBMITTED' | 'SHARE_INVITED' | 'DEVICE_ENROLLED';
  /** Masked number, report reference, device label or viewer name, as the caller may see it. */
  subject: string;
  detail: string | null;
  at: string;
}

export interface DashboardCountDto {
  key: string;
  label: string;
  count: number;
}

/** `GET /v1/dashboard`: the signed-in user's own figures plus platform-wide moderated categories. */
export interface DashboardDto {
  generatedAt: string;
  kpis: DashboardKpisDto;
  activity: DashboardActivityDto[];
  /** Original allocation of numbers in the caller's saved history (not the current carrier). */
  allocation: DashboardCountDto[];
  /** Report signal labels in the caller's saved history over the last 7 days. */
  signals: DashboardCountDto[];
  /** Counting (approved) reports by category across TraceGH; small totals hidden. */
  categories: { threshold: number; items: DashboardCountDto[]; suppressed: number };
  datasetVersion: string | null;
}

/** `GET /v1/admin/overview`: platform totals for admins. Counts only, no people or numbers. */
export interface AdminOverviewDto {
  periodDays: 7 | 14 | 30;
  generatedAt: string;
  kpis: {
    users: number;
    usersNewInPeriod: number;
    lookupsToday: number;
    lookupsYesterday: number;
    reportsPending: number;
    reportsPendingOverThreeDays: number;
    activeShares: number;
    enrolledDevices: number;
    devicesNewInPeriod: number;
    openDisputes: number;
    oldestOpenDisputeAt: string | null;
  };
  /** Lookups and scam checks per day, oldest first, one entry per day of the last 14 days. */
  lookupsPerDay: { day: string; count: number }[];
  reportsByStatus: DashboardCountDto[];
  queueAge: DashboardCountDto[];
  sharesByDuration: DashboardCountDto[];
  health: {
    api: 'up';
    database: 'up' | 'down';
    liveUpdates: 'up' | 'down';
    datasetVersion: string | null;
    lastCleanupAt: string | null;
  };
}

export interface AuditPageMeta extends CursorPageMeta {
  filters: {
    action: string | null;
    outcome: string | null;
    from: string | null;
    to: string | null;
  };
}
