import { describe, expect, it } from 'vitest';
import { NotificationsService } from '../notifications/notifications.service.js';
import { accraMonth, newReference } from './reference.js';
import { categoriesFor, shareFor } from './reports.service.js';

const report = (id: string, category: string) => ({
  id,
  reporterId: id,
  category,
  reviewedAt: new Date('2026-11-20T10:00:00.000Z'),
});

describe('categoriesFor', () => {
  it('shows proportions only with three or more reports', () => {
    expect(categoriesFor([report('a', 'PHISHING')])).toEqual([
      { category: 'PHISHING', share: null },
    ]);
    expect(
      categoriesFor([
        report('a', 'MOBILE_MONEY'),
        report('b', 'MOBILE_MONEY'),
        report('c', 'MOBILE_MONEY'),
        report('d', 'IMPERSONATION'),
        report('e', 'FAKE_PRIZE'),
        report('f', 'MOBILE_MONEY'),
        report('g', 'IMPERSONATION'),
        report('h', 'IMPERSONATION'),
        report('i', 'MOBILE_MONEY'),
        report('j', 'MOBILE_MONEY'),
      ]),
    ).toEqual([
      { category: 'MOBILE_MONEY', share: 'MOST' },
      { category: 'IMPERSONATION', share: 'SOME' },
      { category: 'FAKE_PRIZE', share: 'FEW' },
    ]);
  });

  it('buckets shares as most, some and few', () => {
    expect(shareFor(5, 10)).toBe('MOST');
    expect(shareFor(3, 10)).toBe('SOME');
    expect(shareFor(2, 10)).toBe('FEW');
  });
});

describe('newReference', () => {
  it('uses an unambiguous alphabet and a fixed shape', () => {
    for (let i = 0; i < 200; i += 1) {
      expect(newReference('RPT')).toMatch(/^RPT-[2-9A-HJKMNP-TV-Z]{4}-\d{2}$/);
    }
    expect(newReference('DSP')).toMatch(/^DSP-/);
  });
});

describe('accraMonth', () => {
  it('formats the month in Africa/Accra (UTC+0)', () => {
    expect(accraMonth(new Date('2026-11-30T23:59:00.000Z'))).toBe('2026-11');
    expect(accraMonth(null)).toBeNull();
  });
});

describe('NotificationsService.notify', () => {
  it('honours notification preferences, but sign-in alerts are always sent', async () => {
    const created: { data: { type: string } }[] = [];
    const tx = {
      user: {
        findUnique: () => Promise.resolve({ notifyReviews: false, notifySharing: false }),
      },
      notification: {
        create: (args: { data: { type: string } }) => {
          created.push(args);
          return Promise.resolve();
        },
      },
    };
    const service = new NotificationsService(tx as never);
    await service.notify('u1', { type: 'SHARE_DECLINED', sessionId: 's1' }, tx as never);
    await service.notify(
      'u1',
      { type: 'REPORT_REVIEWED', reportId: 'r1', reference: 'RPT-1', decision: 'APPROVE' },
      tx as never,
    );
    await service.notify(
      'u1',
      { type: 'NEW_SIGN_IN', platformLabel: null, method: 'GOOGLE' },
      tx as never,
    );
    expect(created.map((c) => c.data.type)).toEqual(['NEW_SIGN_IN']);
  });

  it('refuses payload keys that could carry a location, number or email', async () => {
    const created: unknown[] = [];
    const tx = {
      user: {
        findUnique: () => Promise.resolve({ notifyReviews: true, notifySharing: true }),
      },
      notification: {
        create: (args: unknown) => {
          created.push(args);
          return Promise.resolve();
        },
      },
    };
    const service = new NotificationsService(tx as never);
    await service.notify('u1', { type: 'SHARE_DECLINED', sessionId: 's1' }, tx as never);
    await service.notify(
      'u1',
      { type: 'NEW_SIGN_IN', platformLabel: 'Chrome on Android', method: 'PASSWORD' },
      tx as never,
    );
    expect(created).toHaveLength(2);
    await expect(
      service.notify(
        'u1',
        { type: 'SHARE_DECLINED', sessionId: 's1', latitude: 5.6 } as never,
        tx as never,
      ),
    ).rejects.toThrow(/Unsafe notification payload/);
    await expect(
      service.notify(
        'u1',
        { type: 'SHARE_DECLINED', sessionId: 's1', lng: 1 } as never,
        tx as never,
      ),
    ).rejects.toThrow(/Unsafe notification payload/);
    expect(created).toHaveLength(2);
  });
});
