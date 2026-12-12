import { describe, expect, it } from 'vitest';
import { activeNavId, adminNavFor, MAIN_NAV } from './nav-config';

describe('navigation config', () => {
  it('keeps the approved order of the main navigation', () => {
    expect(MAIN_NAV.map((n) => n.label)).toEqual([
      'Overview',
      'Phone Lookup',
      'Live Tracking',
      'My Devices',
      'Location History',
      'Fraud Intelligence',
      'Telecom Lab',
      'Reports',
      'Settings',
    ]);
  });

  it('shows the admin section by role', () => {
    expect(adminNavFor('USER')).toEqual([]);
    expect(adminNavFor('MODERATOR').map((n) => n.id)).toEqual(['moderation']);
    expect(adminNavFor('ADMIN').map((n) => n.id)).toEqual([
      'moderation',
      'audit-logs',
      'admin-overview',
    ]);
  });

  it('matches the longest route prefix', () => {
    const items = [...MAIN_NAV, ...adminNavFor('ADMIN')];
    expect(activeNavId('/lookup', items)).toBe('phone-lookup');
    expect(activeNavId('/lookup/results', items)).toBe('phone-lookup');
    expect(activeNavId('/admin', items)).toBe('admin-overview');
    expect(activeNavId('/admin/audit', items)).toBe('audit-logs');
    expect(activeNavId('/lookups', items)).toBeUndefined();
    expect(activeNavId('/design-system', items)).toBeUndefined();
  });
});
