import type { ReportSignalLabel } from '@tracegh/constants';
import { CircleCheck, CircleHelp, Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { SIGNAL_TEXT } from '@/lib/format';

/**
 * Neutral report signal labels. "Multiple moderated reports" is amber with a warning icon, not
 * red: reports are allegations, not proof (owner decision on screen 07).
 */
export const SIGNAL_STYLE: Record<
  ReportSignalLabel,
  { tone: 'ok' | 'warn' | 'neutral'; icon: LucideIcon; color: string }
> = {
  NO_REPORTS: { tone: 'ok', icon: CircleCheck, color: 'var(--primary-fg)' },
  LIMITED_REPORTS: { tone: 'warn', icon: Info, color: 'var(--warning)' },
  MULTIPLE_MODERATED_REPORTS: { tone: 'warn', icon: TriangleAlert, color: 'var(--warning)' },
  UNAVAILABLE: { tone: 'neutral', icon: CircleHelp, color: 'var(--muted)' },
};

export function SignalBadge({ label }: { label: ReportSignalLabel }): ReactNode {
  const { tone, icon: Icon } = SIGNAL_STYLE[label];
  return (
    <Badge tone={tone}>
      <Icon aria-hidden="true" />
      {SIGNAL_TEXT[label]}
    </Badge>
  );
}
