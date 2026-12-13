/**
 * Query keys. Every private key starts with "private" so one call clears them all on sign-out,
 * session expiry or account deletion; filters are always part of the key.
 */
export const keys = {
  all: ['private'] as const,
  me: () => ['private', 'me'] as const,
  sessions: () => ['private', 'me', 'sessions'] as const,
  dashboard: () => ['private', 'dashboard'] as const,
  lookups: () => ['private', 'lookups'] as const,
  devices: () => ['private', 'devices'] as const,
  deviceRecovery: (id: string) => ['private', 'devices', id, 'recovery'] as const,
  lostDevices: () => ['private', 'lost-devices'] as const,
  lostDevice: (id: string) => ['private', 'lost-devices', id] as const,
  sharing: (scope: 'all' | 'open' = 'all') => ['private', 'sharing', scope] as const,
  sharingSession: (id: string) => ['private', 'sharing', 'session', id] as const,
  history: (sessionId: string) => ['private', 'sharing', 'history', sessionId] as const,
  trails: () => ['private', 'sharing', 'trails'] as const,
  reports: (filter: string) => ['private', 'reports', filter] as const,
  report: (id: string) => ['private', 'reports', 'one', id] as const,
  disputes: () => ['private', 'disputes'] as const,
  regions: () => ['private', 'regions'] as const,
  notifications: (filter: 'all' | 'unread') => ['private', 'notifications', filter] as const,
  unread: () => ['private', 'notifications', 'unread-count'] as const,
  scenarios: () => ['private', 'lab'] as const,
  scenario: (id: string) => ['private', 'lab', id] as const,
  moderationSummary: () => ['private', 'moderation', 'summary'] as const,
  moderationQueue: (kind: 'reports' | 'disputes') => ['private', 'moderation', kind] as const,
  moderationItem: (kind: 'reports' | 'disputes', id: string) =>
    ['private', 'moderation', kind, id] as const,
  adminOverview: (period: number) => ['private', 'admin', 'overview', period] as const,
  audit: (filters: Record<string, string>) => ['private', 'admin', 'audit', filters] as const,
  auditActions: () => ['private', 'admin', 'audit', 'actions'] as const,
};
