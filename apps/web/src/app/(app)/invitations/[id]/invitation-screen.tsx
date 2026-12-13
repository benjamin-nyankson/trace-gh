'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SharingSessionDto } from '@tracegh/types';
import { CircleCheck, CircleX, Clock, MailX } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { PanelError, isNotFound } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { durationLabel, formatTime } from '@/lib/format';
import { useNow } from '@/lib/use-now';

function countdown(iso: string, now: number): string {
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Approved screen 10. */
export function InvitationScreen({ sessionId }: { sessionId: string }): ReactNode {
  const queryClient = useQueryClient();
  const now = useNow(1000);
  const invite = useQuery({
    queryKey: keys.sharingSession(sessionId),
    queryFn: ({ signal }) =>
      apiData<SharingSessionDto>(`/sessions/${encodeURIComponent(sessionId)}`, { signal }),
    refetchInterval: 15_000,
  });
  const store = (s: SharingSessionDto): void => {
    queryClient.setQueryData(keys.sharingSession(sessionId), s);
    void queryClient.invalidateQueries({ queryKey: keys.sharing() });
    void queryClient.invalidateQueries({ queryKey: ['private', 'notifications'] });
  };
  const accept = useMutation({
    mutationFn: () =>
      apiData<SharingSessionDto>(`/sessions/${encodeURIComponent(sessionId)}/accept`, {
        method: 'POST',
        body: { confirmScope: true },
      }),
    onSuccess: store,
  });
  const decline = useMutation({
    mutationFn: () =>
      apiData<SharingSessionDto>(`/sessions/${encodeURIComponent(sessionId)}/revoke`, {
        method: 'POST',
      }),
    onSuccess: store,
  });

  const header = (
    <PageHeader
      title="Location sharing invitation"
      description="Someone wants to share their location with you. Nothing is shared until you accept."
    />
  );
  const side = (
    <Card>
      <CardHeader title="Being a viewer" />
      <ul className="grid gap-2.5 text-sm">
        <li>
          <b className="block">Their choice</b>
          <span className="text-muted">
            They chose to share with you. You can&apos;t request someone&apos;s location.
          </span>
        </li>
        <li>
          <b className="block">It always ends</b>
          <span className="text-muted">
            At the time they chose. Then the location disappears from your screen.
          </span>
        </li>
        <li>
          <b className="block">Keep it to yourself</b>
          <span className="text-muted">
            Please don&apos;t screenshot or pass on someone&apos;s location without their
            permission.
          </span>
        </li>
        <li>
          <b className="block">One-way</b>
          <span className="text-muted">Accepting never shares your location.</span>
        </li>
        <li>
          <b className="block">Where invitations appear</b>
          <span className="text-muted">
            In your TraceGH notifications only. TraceGH never sends invitation links by SMS or email
            in this demo, so a link from elsewhere claiming to be from TraceGH isn&apos;t ours.
          </span>
        </li>
      </ul>
    </Card>
  );

  let body: ReactNode;
  if (invite.isPending) {
    body = <Skeleton className="h-64" aria-label="Loading invitation" />;
  } else if (invite.isError) {
    body = isNotFound(invite.error) ? (
      <EmptyState
        icon={MailX}
        title="This invitation isn't available"
        actions={
          <Link href="/notifications" className={buttonVariants()}>
            Back to notifications
          </Link>
        }
      >
        It may have been for another account, or it no longer exists. Nothing was shared.
      </EmptyState>
    ) : (
      <PanelError
        error={invite.error}
        title="Couldn't load the invitation."
        onRetry={() => void invite.refetch()}
      />
    );
  } else {
    const s = invite.data;
    const name = s.owner.displayName ?? s.owner.email;
    const first = name.split(' ')[0] ?? name;
    const minutes = Math.round(
      (new Date(s.expiresAt).getTime() - new Date(s.createdAt).getTime()) / 60_000,
    );
    if (s.role !== 'VIEWER') {
      body = (
        <EmptyState icon={MailX} title="This is your own share">
          Invitations are answered by the person you invited.
        </EmptyState>
      );
    } else if (s.status === 'ACTIVE' || (s.status === 'PENDING' && s.viewerAccepted)) {
      body = (
        <div className="grid gap-3">
          <Badge tone="ok" className="w-fit">
            Accepted
          </Badge>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CircleCheck aria-hidden="true" className="size-5 text-primary-fg" />
            {accept.isSuccess
              ? `You can now see ${first}'s location`
              : 'You already accepted this invitation'}
          </h2>
          <p className="text-muted">
            Until {formatTime(s.expiresAt)} (Africa/Accra), or until either of you stops. Your own
            location is not shared.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/live" className={buttonVariants({ variant: 'primary' })}>
              Open Live Tracking
            </Link>
            <Button
              variant="danger-outline"
              disabled={decline.isPending}
              onClick={() => {
                decline.mutate();
              }}
            >
              Stop viewing
            </Button>
          </div>
        </div>
      );
    } else if (s.status === 'PENDING') {
      body = (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone="info">Waiting for your answer</Badge>
            <span className="text-muted">
              Invitation expires in{' '}
              <b className="text-text tabular-nums">{countdown(s.inviteExpiresAt, now)}</b> · at{' '}
              {formatTime(s.inviteExpiresAt)}
            </span>
          </div>
          <div>
            <h2 className="text-lg font-semibold">{name} wants to share their location with you</h2>
            <p className="text-sm text-muted">
              TraceGH account {s.owner.email} · sent {formatTime(s.createdAt)}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Inset>
              <p className="text-sm text-muted">Device</p>
              <p className="font-semibold">{s.device.label}</p>
              <p className="text-xs text-muted">{first}&apos;s own enrolled device</p>
            </Inset>
            <Inset>
              <p className="text-sm text-muted">How long</p>
              <p className="font-semibold">{durationLabel(minutes)}</p>
              <p className="text-xs text-muted">
                Until {formatTime(s.expiresAt)} (Africa/Accra), or sooner if either of you stops
              </p>
            </Inset>
            <Inset>
              <p className="text-sm text-muted">What you&apos;ll see</p>
              <p className="font-semibold">
                {s.historyEnabled ? 'Live position and trail' : 'Live position'}
              </p>
              <p className="text-xs text-muted">With the accuracy of each point</p>
            </Inset>
            <Inset>
              <p className="text-sm text-muted">History</p>
              <p className="font-semibold">{s.historyEnabled ? 'Yes, kept 7 days' : 'No'}</p>
              <p className="text-xs text-muted">
                {s.historyEnabled
                  ? `${first} can delete it at any time`
                  : 'Nothing is kept after the session'}
              </p>
            </Inset>
          </div>
          <section>
            <h3 className="font-semibold">If you accept</h3>
            <ul className="mt-1 grid list-disc gap-1 pl-5 text-sm">
              <li>
                You&apos;ll see where {first}&apos;s {s.device.label} is, in Live Tracking, until{' '}
                {formatTime(s.expiresAt)}.
              </li>
              <li>Their location only updates while TraceGH is open on their device.</li>
              <li>
                Your own location is not shared. Accepting doesn&apos;t give {first} anything.
              </li>
              <li>You can stop viewing at any time, and {first} can stop sharing at any time.</li>
            </ul>
          </section>
          {accept.isError ? (
            <PanelError error={accept.error} title="Couldn't accept the invitation." />
          ) : null}
          {decline.isError ? (
            <PanelError error={decline.error} title="Couldn't decline the invitation." />
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={accept.isPending || decline.isPending}
              onClick={() => {
                accept.mutate();
              }}
            >
              Accept
            </Button>
            <Button
              disabled={accept.isPending || decline.isPending}
              onClick={() => {
                decline.mutate();
              }}
            >
              Decline
            </Button>
          </div>
          <p className="text-sm text-muted">
            Don&apos;t know this person? Decline. {first} only sees &ldquo;Declined&rdquo;.
          </p>
        </div>
      );
    } else {
      const reason = s.endReason;
      const [icon, title, text] =
        reason === 'DECLINED' || (decline.isSuccess && !s.viewerAccepted)
          ? [
              CircleX,
              'Invitation declined',
              `Nothing was shared. ${first} sees “Declined” and no reason. If they send a new invitation, you'll get a notification.`,
            ]
          : reason === 'INVITATION_EXPIRED'
            ? [
                Clock,
                'This invitation has expired',
                `Invitations last 15 minutes. Nothing was shared. If you still want to see ${first}'s location, ask them to send a new one.`,
              ]
            : !s.viewerAccepted
              ? [
                  CircleX,
                  `${first} cancelled this invitation`,
                  "Nothing was shared, and there's nothing you need to do.",
                ]
              : [CircleCheck, 'This share has ended', 'Their location was removed from your view.'];
      const Icon = icon;
      body = (
        <EmptyState
          icon={Icon}
          title={title}
          actions={
            <Link href="/notifications" className={buttonVariants()}>
              Back to notifications
            </Link>
          }
        >
          {text}
        </EmptyState>
      );
    }
  }

  return (
    <div className="grid gap-4">
      {header}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card aria-live="polite">{body}</Card>
        {side}
      </div>
    </div>
  );
}
