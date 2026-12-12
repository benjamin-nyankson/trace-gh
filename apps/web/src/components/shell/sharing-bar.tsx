import { Radio, Square, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

export interface ActiveShare {
  viewerName: string;
  /** Pre-formatted remaining time, for example "52 min left". */
  remaining: string;
  deviceName: string;
  /** For example "Live + history". */
  scope: string;
}

/**
 * Persistent indicator shown on every app page while the user is sharing their location
 * (IMPLEMENTATION.md: persistent sharing indicator, expiry countdown and stop control).
 */
export function SharingBar({
  share,
  offline = false,
  onStop,
}: {
  share: ActiveShare;
  offline?: boolean;
  onStop: () => void;
}): ReactNode {
  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-2 z-20 flex flex-wrap items-center gap-2.5 rounded-lg border border-primary-fg/50 bg-[color-mix(in_oklab,var(--primary)_22%,var(--surface))] py-1.5 pr-2 pl-3"
    >
      <span
        aria-hidden="true"
        className="size-2 shrink-0 animate-pulse-dot rounded-full bg-primary-fg shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary-fg)_30%,transparent)]"
      />
      <Radio aria-hidden="true" className="size-4 shrink-0" />
      <span className="min-w-0">
        <strong>Sharing with {share.viewerName}</strong> · <strong>{share.remaining}</strong>
        <span className="text-muted max-md:hidden">
          {' '}
          · {share.deviceName} · {share.scope}
        </span>
      </span>
      {offline ? (
        <Button size="sm" className="ml-auto" disabled>
          <WifiOff aria-hidden="true" />
          Reconnect to stop sharing
        </Button>
      ) : (
        <Button size="sm" variant="danger" className="ml-auto" onClick={onStop}>
          <Square aria-hidden="true" />
          Stop sharing
        </Button>
      )}
    </div>
  );
}
