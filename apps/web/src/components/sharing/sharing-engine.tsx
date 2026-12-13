'use client';

import { useNow } from '@/lib/use-now';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SharingSessionDto } from '@tracegh/types';
import { useEffect, useState, type ReactNode } from 'react';
import { SharingBar } from '@/components/shell/sharing-bar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { apiData, currentCsrfToken } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { scopeLabel, timeLeft } from '@/lib/format';
import { useDevices, useSessions } from '@/lib/queries';
import { createPointUploader } from '@/lib/sharing/point-uploader';
import { createPositionSharer } from '@/lib/sharing/position-sharer';
import { useOnline } from '@/lib/use-online';
import { useUiStore } from '@/stores/ui-store';

export function useStopSharing(): {
  stop: (session: SharingSessionDto) => void;
  pending: boolean;
} {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (id: string) =>
      apiData<SharingSessionDto>(`/sessions/${encodeURIComponent(id)}/revoke`, { method: 'POST' }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: keys.sharing() });
      void queryClient.invalidateQueries({ queryKey: keys.dashboard() });
      void queryClient.invalidateQueries({ queryKey: keys.devices() });
    },
  });
  return {
    stop: (session) => {
      mutation.mutate(session.id);
    },
    pending: mutation.isPending,
  };
}

export { useNow };

/**
 * Runs this browser's location sender for the active session it shares (the session's device is
 * this browser's enrolled device), and shows the persistent sharing bar on every page. Nothing
 * runs in the background: watchPosition stops on stop, session end, sign-out and unmount.
 */
export function SharingEngine(): ReactNode {
  const sessions = useSessions();
  const devices = useDevices();
  const online = useOnline();
  const now = useNow();
  const setSharer = useUiStore((s) => s.setSharer);
  const queryClient = useQueryClient();
  const { stop, pending } = useStopSharing();
  const [confirming, setConfirming] = useState<SharingSessionDto | null>(null);

  const thisDevice = devices.data?.find((d) => d.isThisDevice);
  const owned = (sessions.data ?? []).filter(
    (s) => s.role === 'OWNER' && (s.status === 'ACTIVE' || s.status === 'PENDING'),
  );
  const active = owned.filter((s) => s.status === 'ACTIVE');
  const sending = active.find((s) => s.device.id === thisDevice?.id);
  const sendingId = sending?.id ?? null;

  useEffect(() => {
    if (!sendingId) {
      setSharer(null);
      return undefined;
    }
    const sharer = createPositionSharer({
      geolocation: typeof navigator !== 'undefined' ? navigator.geolocation : undefined,
      upload: createPointUploader({ sessionId: sendingId, csrfToken: currentCsrfToken }),
      onState: (state) => {
        setSharer({ sessionId: sendingId, state });
        if (state === 'stopped' || state === 'denied') {
          void queryClient.invalidateQueries({ queryKey: keys.sharing() });
        }
      },
    });
    sharer.start();
    return () => {
      sharer.stop();
      setSharer(null);
    };
  }, [sendingId, setSharer, queryClient]);

  const shown = active[0];
  if (!shown) return null;
  return (
    <>
      <SharingBar
        share={{
          viewerName: shown.viewer.displayName ?? shown.viewer.email,
          remaining: timeLeft(shown.expiresAt, now),
          deviceName: shown.device.label,
          scope: scopeLabel(shown.historyEnabled),
        }}
        offline={!online}
        onStop={() => {
          setConfirming(shown);
        }}
      />
      <Dialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
      >
        <DialogContent
          title={`Stop sharing with ${confirming?.viewer.displayName ?? 'your viewer'}?`}
          description={`${confirming?.viewer.displayName ?? 'They'} will immediately stop seeing ${confirming?.device.label ?? 'this device'}'s location. Saved history follows your retention setting. You can start a new session later.`}
          footer={
            <>
              <DialogClose asChild>
                <Button>Keep sharing</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={pending}
                onClick={() => {
                  if (confirming) stop(confirming);
                  setConfirming(null);
                }}
              >
                Stop sharing
              </Button>
            </>
          }
        />
      </Dialog>
    </>
  );
}
