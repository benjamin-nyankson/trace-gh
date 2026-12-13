import type { NotificationDto, NotificationPayloadDto } from '@tracegh/types';
import { describe, expect, it } from 'vitest';
import { notificationContent } from '@/components/notifications/notification-content';
import { phoneErrorFromApi, phoneFeedback } from '@/components/numbers/phone-field';
import { detailString } from '@/lib/api/details';
import { looksLikePhoneNumber } from '@/lib/devices';
import { dayHeading } from '@/lib/format';

function note(payload: NotificationPayloadDto): NotificationDto {
  return { id: 'n', type: payload.type, payload, readAt: null, createdAt: '2026-12-13T10:00:00Z' };
}

describe('dayHeading', () => {
  const now = new Date('2026-12-13T15:00:00Z');
  it('groups by Accra day: today, yesterday, then a dated heading', () => {
    expect(dayHeading('2026-12-13T08:00:00Z', now)).toBe('Today');
    expect(dayHeading('2026-12-12T08:00:00Z', now)).toBe('Yesterday');
    expect(dayHeading('2026-12-01T08:00:00Z', now)).toMatch(/1 Dec 2026/);
  });
});

describe('phone input feedback', () => {
  it('waits for a few characters, then accepts or explains', () => {
    expect(phoneFeedback('02')).toBeNull();
    expect(phoneFeedback('0241234567')).toEqual({ ok: true, text: 'Looks like 024 123 4567' });
    expect(phoneFeedback('+44 20 7946 0000')?.ok).toBe(false);
    expect(phoneFeedback('02412')?.text).toMatch(/Wrong length/);
  });

  it('maps only known API rejection reasons', () => {
    expect(phoneErrorFromApi({ reason: 'NOT_GHANA' })).toMatch(/Not a Ghana number/);
    expect(phoneErrorFromApi({ reason: 'SOMETHING_ELSE' })).toBeNull();
    expect(phoneErrorFromApi(null)).toBeNull();
    expect(detailString({ reason: 'X' }, 'reason')).toBe('X');
    expect(detailString({ reason: 3 }, 'reason')).toBeNull();
  });
});

describe('looksLikePhoneNumber', () => {
  it('flags labels with seven or more digits', () => {
    expect(looksLikePhoneNumber('Kofi phone 2')).toBe(false);
    expect(looksLikePhoneNumber('024 123 4567')).toBe(true);
  });
});

describe('notificationContent', () => {
  it('never names the person who declined an invitation', () => {
    const c = notificationContent(note({ type: 'SHARE_DECLINED', sessionId: 's' }));
    expect(c.title).toBe('Your invitation was declined');
    expect(`${c.title} ${c.detail}`).not.toMatch(/@|\d{7}/);
  });

  it('links a reviewed report to its own page', () => {
    const c = notificationContent(
      note({ type: 'REPORT_REVIEWED', reportId: 'r 1', reference: 'RPT-1', decision: 'REJECT' }),
    );
    expect(c.action?.href).toBe('/reports?open=r%201');
    expect(c.detail).toMatch(/wasn't approved/);
  });

  it('covers every payload type without location wording', () => {
    const payloads: NotificationPayloadDto[] = [
      { type: 'DISPUTE_REVIEWED', disputeId: 'd', reference: 'DSP-1', decision: 'UPHOLD' },
      {
        type: 'SHARE_INVITATION',
        sessionId: 's',
        ownerName: 'Kofi Test',
        durationMinutes: 60,
        historyEnabled: false,
        inviteExpiresAt: '2026-12-13T11:00:00Z',
      },
      {
        type: 'SHARE_ENDED',
        sessionId: 's',
        reason: 'EXPIRED',
        otherName: null,
        deviceLabel: 'Synthetic phone',
        role: 'OWNER',
      },
      { type: 'NEW_SIGN_IN', platformLabel: 'Chrome on Windows', method: 'PASSWORD' },
    ];
    for (const p of payloads) {
      const c = notificationContent(note(p));
      expect(c.title.length).toBeGreaterThan(0);
      expect(`${c.title} ${c.detail}`).not.toMatch(/latitude|longitude|coordinates/i);
    }
  });
});
