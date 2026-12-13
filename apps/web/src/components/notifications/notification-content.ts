import type { SessionEndReason } from '@tracegh/constants';
import type { NotificationDto } from '@tracegh/types';
import {
  CircleCheck,
  CircleStop,
  CircleX,
  Gavel,
  LogIn,
  UserPlus,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import { durationLabel, formatTime, scopeLabel } from '@/lib/format';

export interface NotificationContent {
  icon: LucideIcon;
  tone: 'ok' | 'info' | 'warn' | 'muted';
  title: string;
  detail: string;
  action: { href: string; label: string } | null;
}

const ENDED: Record<SessionEndReason, string> = {
  OWNER_STOPPED: 'was stopped',
  VIEWER_LEFT: 'ended because the viewer stopped watching',
  DECLINED: 'was declined',
  EXPIRED: 'reached its end time',
  INVITATION_EXPIRED: 'ended because the invitation expired',
  DEVICE_REVOKED: 'ended because the device was removed',
};

/** Words for each notification. Payloads never carry locations, numbers or emails. */
export function notificationContent(n: NotificationDto): NotificationContent {
  const p = n.payload;
  switch (p.type) {
    case 'REPORT_REVIEWED':
      return {
        icon: p.decision === 'APPROVE' ? CircleCheck : CircleX,
        tone: p.decision === 'APPROVE' ? 'ok' : 'muted',
        title: 'Your report was reviewed',
        detail:
          p.decision === 'APPROVE'
            ? `${p.reference} was approved. It now counts toward that number's label. Your name and text aren't shown.`
            : `${p.reference} wasn't approved. Open it to see the moderator's reason.`,
        action: { href: `/reports?open=${encodeURIComponent(p.reportId)}`, label: 'Open report' },
      };
    case 'DISPUTE_REVIEWED':
      return {
        icon: Gavel,
        tone: p.decision === 'UPHOLD' ? 'ok' : 'muted',
        title: 'Your dispute was reviewed',
        detail:
          p.decision === 'UPHOLD'
            ? `${p.reference} was upheld. The reports it listed no longer count.`
            : `${p.reference} was dismissed. The reports still count.`,
        action: { href: '/fraud?tab=disputes', label: 'View dispute' },
      };
    case 'SHARE_INVITATION':
      return {
        icon: UserPlus,
        tone: 'info',
        title: `${p.ownerName} invited you to see their location`,
        detail: `${durationLabel(p.durationMinutes)}, ${scopeLabel(p.historyEnabled).toLowerCase()}. The invitation expires at ${formatTime(p.inviteExpiresAt)}.`,
        action: {
          href: `/invitations/${encodeURIComponent(p.sessionId)}`,
          label: 'View invitation',
        },
      };
    case 'SHARE_ENDED': {
      const who = p.otherName ?? (p.role === 'OWNER' ? 'your viewer' : 'the owner');
      return {
        icon: CircleStop,
        tone: 'muted',
        title:
          p.role === 'OWNER' ? `Your share with ${who} ended` : `${who}'s share with you ended`,
        detail:
          p.role === 'OWNER'
            ? `The share${p.deviceLabel ? ` from ${p.deviceLabel}` : ''} ${ENDED[p.reason]}. ${p.otherName ?? 'They'} can no longer see your location.`
            : `The share ${ENDED[p.reason]}. Their location is no longer shown to you.`,
        action: null,
      };
    }
    case 'SHARE_DECLINED':
      return {
        icon: UserX,
        tone: 'muted',
        title: 'Your invitation was declined',
        detail: "Nothing was shared. The person you invited doesn't see any details about you.",
        action: null,
      };
    case 'NEW_SIGN_IN':
      return {
        icon: LogIn,
        tone: 'warn',
        title: 'New sign-in to your account',
        detail: `${p.platformLabel ?? 'An unknown browser'}${p.method === 'GOOGLE' ? ' with Google' : ''}, ${formatTime(n.createdAt)}. If this wasn't you, sign that session out and change your password.`,
        action: { href: '/settings#sessions', label: 'Review sessions' },
      };
  }
}
