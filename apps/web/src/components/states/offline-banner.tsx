'use client';

import { RotateCw, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';

/**
 * Offline notice (screen 23). Nothing private is stored for offline use, so map panels and
 * shared locations stay empty until the connection returns.
 */
export function OfflineBanner({ sharingEndsAt }: { sharingEndsAt?: string | null }): ReactNode {
  return (
    <Banner
      tone="warn"
      icon={WifiOff}
      role="status"
      action={
        <Button
          size="sm"
          onClick={() => {
            window.location.reload();
          }}
        >
          <RotateCw aria-hidden="true" />
          Retry now
        </Button>
      }
    >
      <p>
        <strong>You&apos;re offline.</strong> Lookups, reports and settings need a connection.
        {sharingEndsAt ? (
          <>
            {' '}
            <strong>Your location isn&apos;t being sent</strong>, and your share still ends on time
            at{' '}
            {new Date(sharingEndsAt).toLocaleTimeString('en-GH', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'Africa/Accra',
            })}
            .
          </>
        ) : null}{' '}
        Maps, locations and private data are never stored for offline use.
      </p>
    </Banner>
  );
}
