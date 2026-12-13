import type { DisputeStatus, FraudReportStatus } from '@tracegh/constants';

export const REPORT_STATUS: Record<
  FraudReportStatus,
  { label: string; tone: 'neutral' | 'ok' | 'warn' | 'info' | 'error'; help: string }
> = {
  PENDING: {
    label: 'Pending',
    tone: 'info',
    help: 'Waiting for a moderator. You can correct it or withdraw it.',
  },
  APPROVED: {
    label: 'Approved',
    tone: 'ok',
    help: "Counts toward the number's label for 12 months. Your name and text are never shown. You can still withdraw it.",
  },
  REJECTED: {
    label: 'Not approved',
    tone: 'neutral',
    help: "Didn't meet the rules. The moderator's reason is shown.",
  },
  WITHDRAWN: { label: 'Withdrawn', tone: 'neutral', help: "You took it back. It isn't counted." },
};

export const DISPUTE_STATUS: Record<
  DisputeStatus,
  { label: string; tone: 'neutral' | 'ok' | 'warn' }
> = {
  OPEN: { label: 'Under review', tone: 'warn' },
  UPHELD: { label: 'Upheld', tone: 'ok' },
  DISMISSED: { label: 'Dismissed', tone: 'neutral' },
};
