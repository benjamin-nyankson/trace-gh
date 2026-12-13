import type { Page, Route } from '@playwright/test';
import type { Role } from '@tracegh/constants';
import type {
  AdminOverviewDto,
  AuditEventDto,
  AuthSessionDto,
  DashboardDto,
  DeviceDto,
  DisputeDto,
  FraudReportDto,
  LookupHistoryItemDto,
  ModerationQueueItemDto,
  ModerationReportDto,
  ModerationSummaryDto,
  NotificationDto,
  NumberLookupResultDto,
  ScamCheckResultDto,
  SharingSessionDto,
  SimulationScenarioSummaryDto,
  TrailSummaryDto,
  UserProfileDto,
} from '@tracegh/types';

/**
 * Synthetic API responses for browser tests of the signed-in screens. Every value is made up:
 * example.com addresses, masked numbers only, no coordinates. Typed with the shared DTOs so a
 * stub cannot drift from the API contract without a type error.
 */
const NOW = new Date();
const ago = (minutes: number): string => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const ahead = (minutes: number): string => new Date(NOW.getTime() + minutes * 60_000).toISOString();

export function profile(role: Role = 'USER'): UserProfileDto {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'kofi.test@example.com',
    displayName: 'Kofi Test',
    role,
    verifiedAt: ago(60 * 24 * 10),
    createdAt: ago(60 * 24 * 30),
    hasPassword: true,
    linkedProviders: [],
    preferences: {
      historyByDefault: false,
      saveLookupsByDefault: false,
      notifyReviews: true,
      notifySharing: true,
    },
  };
}

const dashboard: DashboardDto = {
  generatedAt: NOW.toISOString(),
  kpis: {
    lookups7d: 4,
    lookupsPrev7d: 2,
    savedHistory: 3,
    enrolledDevices: 1,
    devicesLastSeenAt: ago(5),
    sharing: 0,
    viewing: 0,
    reportsPending: 1,
    reportsApproved: 1,
    unreadNotifications: 1,
  },
  activity: [
    { type: 'LOOKUP', subject: '+233 54 *** **06', detail: 'MTN', at: ago(30) },
    { type: 'REPORT_SUBMITTED', subject: 'RPT-TEST-01', detail: null, at: ago(90) },
  ],
  allocation: [{ key: 'MTN', label: 'MTN', count: 3 }],
  signals: [{ key: 'NO_REPORTS', label: 'No moderated reports', count: 3 }],
  categories: { threshold: 10, items: [], suppressed: 0 },
  datasetVersion: 'synthetic-test',
};

const notifications: NotificationDto[] = [
  {
    id: 'n1',
    type: 'REPORT_REVIEWED',
    payload: {
      type: 'REPORT_REVIEWED',
      reportId: 'r1',
      reference: 'RPT-TEST-01',
      decision: 'APPROVE',
    },
    readAt: null,
    createdAt: ago(20),
  },
  {
    id: 'n2',
    type: 'NEW_SIGN_IN',
    payload: { type: 'NEW_SIGN_IN', platformLabel: 'Chrome on Windows', method: 'PASSWORD' },
    readAt: ago(60 * 24),
    createdAt: ago(60 * 26),
  },
];

const history: LookupHistoryItemDto[] = [
  {
    id: 'h1',
    kind: 'LOOKUP',
    maskedNumber: '+233 54 *** **06',
    originalProvider: 'MTN',
    reportLabel: 'NO_REPORTS',
    createdAt: ago(30),
  },
];

export const lookupResult: NumberLookupResultDto = {
  normalized: '+233541234506',
  nationalFormat: '054 123 4506',
  maskedNumber: '+233 54 *** **06',
  possibleFormat: true,
  validFormat: true,
  numberType: 'MOBILE',
  allocationStatus: 'FOUND',
  originalProvider: {
    providerCode: 'MTN',
    providerName: 'Synthetic Test Operator',
    prefix: '54',
    sourceUrl: 'https://example.com/numbering-plan',
    datasetVersion: 'synthetic-test',
  },
  currentProvider: null,
  currentProviderStatus: 'UNAVAILABLE',
  reportSummary: { label: 'NO_REPORTS', disputeUnderReview: false },
  datasetVersion: 'synthetic-test',
  savedToHistory: false,
  disclaimers: ['Original allocation only. The number may have been ported.'],
};

const scamCheck: ScamCheckResultDto = {
  maskedNumber: '+233 54 *** **06',
  nationalFormat: '054 123 4506',
  label: 'LIMITED_REPORTS',
  mostRecentApprovedMonth: '2026-11',
  disputeUnderReview: false,
  categories: [{ category: 'MOBILE_MONEY', share: null }],
  savedToHistory: false,
  disclaimers: ['Moderated reports are allegations, not proof.'],
};

const reports: FraudReportDto[] = [
  {
    id: 'r1',
    reference: 'RPT-TEST-01',
    maskedNumber: '+233 54 *** **06',
    category: 'MOBILE_MONEY',
    description: 'Synthetic description for a browser test.',
    incidentAt: ago(60 * 24 * 3),
    regionCode: 'GH-AA',
    status: 'PENDING',
    counting: false,
    redactedNumberCount: 0,
    canCorrect: true,
    canWithdraw: true,
    canRequestReview: false,
    createdAt: ago(90),
    timeline: [{ type: 'SUBMITTED', at: ago(90), decision: null, reason: null }],
  },
];
const disputes: DisputeDto[] = [];

const devices: DeviceDto[] = [
  {
    id: 'd1',
    label: 'Synthetic phone',
    status: 'ENROLLED',
    isThisDevice: true,
    platformLabel: 'Chrome on Android',
    enrolledAt: ago(60 * 24 * 5),
    lastSeenAt: ago(5),
    revokedAt: null,
    createdAt: ago(60 * 24 * 5),
    openSessionCount: 0,
    sharingWith: [],
  },
];

const endedSession: SharingSessionDto = {
  id: 's1',
  role: 'OWNER',
  status: 'REVOKED',
  ownerConsented: true,
  viewerAccepted: true,
  historyEnabled: true,
  device: { id: 'd1', label: 'Synthetic phone' },
  owner: { displayName: 'Kofi Test', email: 'kofi.test@example.com' },
  viewer: { displayName: 'Ama Test', email: 'am•••@example.com' },
  createdAt: ago(180),
  inviteExpiresAt: ago(170),
  expiresAt: ago(60),
  endedAt: ago(120),
  endReason: 'OWNER_STOPPED',
};
const trails: TrailSummaryDto[] = [
  { session: endedSession, pointCount: 0, firstPointAt: null, lastPointAt: null, keptUntil: null },
];

const authSessions: AuthSessionDto[] = [
  {
    id: 'a1',
    createdAt: ago(60),
    expiresAt: ahead(60 * 24 * 7),
    current: true,
    platformLabel: 'Chrome on Windows',
  },
];

const scenarios: SimulationScenarioSummaryDto[] = [];

const adminOverview: AdminOverviewDto = {
  periodDays: 7,
  generatedAt: NOW.toISOString(),
  kpis: {
    users: 12,
    usersNewInPeriod: 3,
    lookupsToday: 5,
    lookupsYesterday: 4,
    reportsPending: 2,
    reportsPendingOverThreeDays: 0,
    activeShares: 1,
    enrolledDevices: 6,
    devicesNewInPeriod: 1,
    openDisputes: 0,
    oldestOpenDisputeAt: null,
  },
  lookupsPerDay: Array.from({ length: 14 }, (_, i) => ({
    day: new Date(NOW.getTime() - (13 - i) * 86_400_000).toISOString().slice(0, 10),
    count: i % 4,
  })),
  reportsByStatus: [{ key: 'PENDING', label: 'Pending', count: 2 }],
  queueAge: [{ key: 'UNDER_1D', label: 'Under 1 day', count: 2 }],
  sharesByDuration: [{ key: '60', label: '1 hour', count: 1 }],
  health: {
    api: 'up',
    database: 'up',
    liveUpdates: 'up',
    datasetVersion: 'synthetic-test',
    lastCleanupAt: ago(10),
  },
};

const moderationSummary: ModerationSummaryDto = {
  pendingReports: 1,
  waitingOverThreeDays: 0,
  openDisputes: 0,
};
const queueItem: ModerationQueueItemDto = {
  id: 'm1',
  reference: 'RPT-TEST-02',
  maskedNumber: '+233 20 *** **11',
  category: 'IMPERSONATION',
  submittedAt: ago(120),
  reReview: false,
};
const moderationReport: ModerationReportDto = {
  ...queueItem,
  description: 'Synthetic report text for a browser test.',
  incidentAt: null,
  regionCode: null,
  redactedNumberCount: 1,
  previousReview: null,
  numberContext: { label: 'NO_REPORTS', pendingReports: 1, openDisputes: 0 },
};

const auditEvents: AuditEventDto[] = [
  {
    id: 'e1',
    actorRef: 'usr_…0001',
    actorRole: 'ADMIN',
    action: 'AUTH_LOGIN',
    resourceType: 'User',
    resourceId: null,
    outcome: 'SUCCESS',
    requestId: '11111111-2222-4333-8444-555555555555',
    createdAt: ago(15),
  },
  {
    id: 'e2',
    actorRef: null,
    actorRole: null,
    action: 'AUTH_LOGIN',
    resourceType: 'User',
    resourceId: null,
    outcome: 'FAILURE',
    requestId: '66666666-7777-4888-8999-000000000000',
    createdAt: ago(40),
  },
];

interface Body {
  data: unknown;
  meta?: unknown;
}
type Handler = (route: Route, url: URL) => Body | { status: number; body: unknown } | undefined;

const page1 = { nextCursor: null, limit: 20 };
const forbidden = {
  status: 403,
  body: { code: 'FORBIDDEN', message: 'Forbidden', requestId: 'req-test-403', details: null },
};

/** GET responses by path (after /api/v1). */
function getRoutes(role: Role): Record<string, Body | typeof forbidden> {
  const admin = role === 'ADMIN';
  const mod = role === 'ADMIN' || role === 'MODERATOR';
  return {
    '/me': { data: profile(role) },
    '/auth/csrf': { data: { csrfToken: 'test-csrf' } },
    '/dashboard': { data: dashboard },
    '/notifications': { data: notifications, meta: { ...page1, unreadCount: 1 } },
    '/lookups': { data: history, meta: page1 },
    '/reports/mine': { data: reports, meta: page1 },
    '/disputes/mine': { data: disputes },
    '/devices': { data: devices },
    '/lost-devices': { data: [] },
    '/sessions': { data: [] },
    '/sessions/trails': { data: trails },
    '/me/sessions': { data: authSessions },
    '/simulation/scenarios': { data: scenarios, meta: { limit: 10, remaining: 10 } },
    '/admin/overview': admin ? { data: adminOverview } : forbidden,
    '/admin/audit': admin
      ? {
          data: auditEvents,
          meta: { ...page1, filters: { action: null, outcome: null, from: null, to: null } },
        }
      : forbidden,
    '/admin/audit/actions': admin ? { data: ['AUTH_LOGIN', 'ACCOUNT_EXPORT'] } : forbidden,
    '/moderation/summary': mod ? { data: moderationSummary } : forbidden,
    '/moderation/reports': mod ? { data: [queueItem], meta: page1 } : forbidden,
    '/moderation/reports/m1': mod ? { data: moderationReport } : forbidden,
    '/moderation/disputes': mod ? { data: [], meta: page1 } : forbidden,
  };
}

const postRoutes: Record<string, Body> = {
  '/numbers/lookup': { data: lookupResult },
  '/reports/check': { data: scamCheck },
};

export interface ApiStub {
  /** Requests that had no stub: a test should expect this to stay empty. */
  unhandled: string[];
  /** Every request body sent, by "METHOD path". */
  sent: { key: string; body: string | null }[];
}

/** Answers `/api/v1/*` with synthetic data for a signed-in user of the given role. */
export async function stubApi(
  page: Page,
  role: Role = 'USER',
  extra: Record<string, Handler> = {},
): Promise<ApiStub> {
  const stub: ApiStub = { unhandled: [], sent: [] };
  const gets = getRoutes(role);
  // Live updates are not exercised here; refuse the socket so nothing leaves the browser.
  await page.route('**/socket.io/**', (route) => route.abort());
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = route.request().method();
    const key = `${method} ${path}`;
    stub.sent.push({ key, body: route.request().postData() });
    const custom = extra[key]?.(route, url);
    const found = custom ?? (method === 'GET' ? gets[path] : postRoutes[path]);
    if (!found) {
      stub.unhandled.push(key);
      await route.fulfill({
        status: 404,
        json: { code: 'NOT_FOUND', message: 'Not found', requestId: 'req-test-404', details: null },
      });
      return;
    }
    if ('status' in found) {
      await route.fulfill({ status: found.status, json: found.body });
      return;
    }
    await route.fulfill({ status: 200, json: found });
  });
  return stub;
}
