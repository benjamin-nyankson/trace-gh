'use client';

import type { SharingSessionDto } from '@tracegh/types';
import { Radio, Share2, Wifi, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { GhanaMap } from '@/components/map/ghana-map';
import { SHARING_LEGEND } from '@/components/map/sharing-legend';
import { SessionRow, otherName, type LiveState } from '@/components/sharing/session-row';
import { useStopSharing } from '@/components/sharing/sharing-engine';
import { PageHeader } from '@/components/shell/page-header';
import { PanelError } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { formatTime, timeAgo } from '@/lib/format';
import { useSessions } from '@/lib/queries';
import { useLiveLocations } from '@/lib/sharing/use-live-locations';
import { useMapPage } from '@/lib/sharing/use-map-page';
import { useSessionLocations, type SessionLocation } from '@/lib/sharing/use-session-locations';
import { useNow } from '@/lib/use-now';
import { useOnline } from '@/lib/use-online';

function liveState(
  item: SessionLocation | undefined,
  s: SharingSessionDto,
  paused: boolean,
): LiveState {
  if (s.status === 'PENDING') return 'pending';
  if (s.status !== 'ACTIVE') return 'ended';
  if (paused) return 'paused';
  if (!item?.location?.point) return 'waiting';
  return item.location.stale ? 'stale' : 'live';
}

/** Approved screen 08. */
export function LiveTrackingScreen(): ReactNode {
  useMapPage();
  const online = useOnline();
  const now = useNow(5000);
  const sessions = useSessions();
  const list = sessions.data ?? [];
  const { items, points } = useSessionLocations(list);
  const connection = useLiveLocations(list);
  const { stop, pending } = useStopSharing();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const paused = !online || connection === 'reconnecting';
  const visible = list.filter(
    (s) => s.status === 'ACTIVE' || s.status === 'PENDING' || s.endedAt !== null,
  );
  const viewing = visible.filter((s) => s.role === 'VIEWER');
  const selected =
    visible.find((s) => s.id === selectedId) ?? visible.find((s) => s.status === 'ACTIVE') ?? null;
  const selectedItem = items.find((i) => i.session.id === selected?.id);
  const point = selectedItem?.location?.point ?? null;
  const ended = list.filter(
    (s) => s.role === 'VIEWER' && s.status !== 'ACTIVE' && s.status !== 'PENDING' && s.endedAt,
  );
  const latestEnded = ended[0];
  const noteFor = (): string | undefined => {
    if (paused) return 'Connection lost. Points are paused, not live.';
    if (points.length > 0) return undefined;
    if (list.some((s) => s.status === 'ACTIVE'))
      return 'Waiting for the first location. The sharer’s browser has to allow location access.';
    return 'No shared locations right now.';
  };
  const note = noteFor();

  return (
    <div className="grid gap-4">
      <PageHeader
        title="Live Tracking"
        description="Only people who chose to share with you, and your own shares. Locations come from consenting devices, never from phone numbers."
        tools={
          <>
            <Badge
              tone={paused ? 'warn' : connection === 'connected' ? 'ok' : 'neutral'}
              className="page-tool h-8"
            >
              {paused ? <WifiOff aria-hidden="true" /> : <Wifi aria-hidden="true" />}
              {paused
                ? 'Reconnecting…'
                : connection === 'connected'
                  ? 'Connected · live updates'
                  : 'Updates every 20 s'}
            </Badge>
            <Link
              href="/live/share"
              className={buttonVariants({ variant: 'primary', className: 'page-tool' })}
            >
              <Share2 aria-hidden="true" /> Share my location
            </Link>
          </>
        }
      />
      {latestEnded?.endedAt && now - new Date(latestEnded.endedAt).getTime() < 10 * 60_000 ? (
        <Banner
          tone="neutral"
          title={`${otherName(latestEnded)} stopped sharing at ${formatTime(latestEnded.endedAt)}.`}
        >
          Their location was removed from your view.
        </Banner>
      ) : null}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="flex flex-col p-0">
          <CardHeader
            className="mb-0 px-4 pt-3.5 pb-3"
            title="Authorized shared locations"
            description="Accuracy circle and capture time shown for every point. Africa/Accra time."
          />
          <GhanaMap
            label="Map of Ghana with authorised shared locations"
            className="m-3 mt-0 h-[420px] lg:h-[560px]"
            {...(points.length > 0 ? { legend: SHARING_LEGEND } : {})}
            points={paused ? points.map((p) => ({ ...p, stale: true })) : points}
            fitKey={points.map((p) => p.id).join(',')}
            {...(note ? { overlayNote: note } : {})}
          />
        </Card>
        <div className="grid gap-3">
          <Card>
            <CardHeader
              title="Sessions"
              description="Consented, time-limited. Either side can end them."
            />
            {sessions.isPending ? (
              <Skeleton className="h-24" />
            ) : sessions.isError ? (
              <PanelError
                error={sessions.error}
                title="Couldn't load your sessions."
                onRetry={() => void sessions.refetch()}
              />
            ) : visible.length === 0 ? (
              <EmptyState
                icon={Radio}
                title="No one is sharing with you right now"
                className="py-4"
              >
                You only see a location when its owner invites you and you accept. You can&apos;t
                search for a person or a phone number here.
              </EmptyState>
            ) : (
              <ul className="grid gap-2">
                {visible.map((s) => (
                  <SessionRow
                    key={s.id}
                    session={s}
                    now={now}
                    state={liveState(
                      items.find((i) => i.session.id === s.id),
                      s,
                      paused,
                    )}
                    selected={selected?.id === s.id}
                    onSelect={() => {
                      setSelectedId(s.id);
                    }}
                    onStop={() => {
                      stop(s);
                    }}
                    stopping={pending}
                  />
                ))}
              </ul>
            )}
            {viewing.length === 0 && visible.length > 0 ? (
              <p className="mt-2 text-sm text-muted">Invitations you accept appear here.</p>
            ) : null}
          </Card>
          {selected?.status === 'ACTIVE' ? (
            <Card>
              <CardHeader
                title={
                  selected.role === 'OWNER' ? 'Your location' : `${otherName(selected)}'s location`
                }
                description="Selected on the map"
              />
              <Inset>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                  <dt className="text-muted">Captured</dt>
                  <dd className="text-right font-semibold">
                    {point
                      ? `${formatTime(point.capturedAt)} (${timeAgo(point.capturedAt, now)})`
                      : 'No location yet'}
                  </dd>
                  <dt className="text-muted">Accuracy</dt>
                  <dd className="text-right font-semibold">
                    {point ? `±${String(Math.round(point.accuracyM))} m` : 'n/a'}
                  </dd>
                  <dt className="text-muted">Status</dt>
                  <dd className="text-right font-semibold">
                    {paused
                      ? 'Paused, reconnecting'
                      : !point
                        ? 'Waiting for first point'
                        : selectedItem?.location?.stale
                          ? 'Not live (over 2 min)'
                          : 'Live'}
                  </dd>
                  <dt className="text-muted">Session ends</dt>
                  <dd className="text-right font-semibold">{formatTime(selected.expiresAt)}</dd>
                </dl>
              </Inset>
              <p className="mt-2 text-xs text-muted">
                Locations update only while TraceGH is open on the sharing phone. TraceGH never
                tracks in the background, so a point goes stale when the app is closed.
              </p>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
