'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SHARING_DURATION_MINUTES } from '@tracegh/constants';
import type { DeviceDto, SharingSessionDto } from '@tracegh/types';
import { CircleCheck, Clock, LocateFixed, MapPinOff, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStopSharing } from '@/components/sharing/sharing-engine';
import { PageHeader } from '@/components/shell/page-header';
import { PanelError } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { api, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { useProfile } from '@/lib/auth/signed-in';
import { cn } from '@/lib/cn';
import {
  durationLabel,
  formatDate,
  formatDateTime,
  formatTime,
  scopeLabel,
  timeAgo,
} from '@/lib/format';
import { useDevices, useSessions } from '@/lib/queries';
import { requestLocationPermission } from '@/lib/sharing/geolocation-permission';
import { useSessionLocations } from '@/lib/sharing/use-session-locations';
import { useNow } from '@/lib/use-now';

type Step = 1 | 2 | 3 | 4;
type Duration = (typeof SHARING_DURATION_MINUTES)[number];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function countdown(iso: string, now: number): string {
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return h > 0 ? `${String(h)}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/** Approved screen 09. */
export function ShareLocationScreen(): ReactNode {
  const profile = useProfile();
  const queryClient = useQueryClient();
  const devices = useDevices();
  const sessions = useSessions();
  const now = useNow(1000);
  const { stop, pending: stopping } = useStopSharing();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<Step>(1);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [emailTried, setEmailTried] = useState(false);
  const [duration, setDuration] = useState<Duration>(60);
  const [history, setHistory] = useState(profile.preferences.historyByDefault);
  const [consent, setConsent] = useState(false);
  const [consentTried, setConsentTried] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const enrolled = (devices.data ?? []).filter((d) => d.status === 'ENROLLED');
  const revoked = (devices.data ?? []).filter((d) => d.status === 'REVOKED');
  const device = enrolled.find(
    (d) => d.id === (deviceId ?? enrolled.find((e) => e.isThisDevice)?.id ?? enrolled[0]?.id),
  );
  const session = sessions.data?.find((s) => s.id === sessionId) ?? null;
  const { items } = useSessionLocations(session ? [session] : []);
  const lastPoint = items[0]?.location?.point ?? null;
  const emailInvalid =
    !EMAIL.test(email.trim()) || email.trim().toLowerCase() === profile.email.toLowerCase();

  useEffect(() => {
    headingRef.current?.focus();
  }, [step, sessionId, blocked]);

  const start = useMutation({
    mutationFn: async (input: { device: DeviceDto }) => {
      if (input.device.isThisDevice) {
        const permission = await requestLocationPermission();
        if (permission !== 'granted') return null;
      }
      const created = await apiData<SharingSessionDto>('/sessions', {
        method: 'POST',
        body: {
          deviceId: input.device.id,
          viewerEmail: email.trim(),
          durationMinutes: duration,
          historyEnabled: history,
        },
      });
      return apiData<SharingSessionDto>(`/sessions/${encodeURIComponent(created.id)}/grant`, {
        method: 'POST',
        body: { confirm: true },
      });
    },
    onSuccess: (created) => {
      if (!created) {
        setBlocked(true);
        return;
      }
      queryClient.setQueryData<SharingSessionDto[]>(keys.sharing(), (old) => [
        created,
        ...(old ?? []).filter((s) => s.id !== created.id),
      ]);
      void queryClient.invalidateQueries({ queryKey: keys.sharing() });
      void queryClient.invalidateQueries({ queryKey: keys.dashboard() });
      setSessionId(created.id);
    },
  });
  const deleteTrail = useMutation({
    mutationFn: (id: string) =>
      api(`/sessions/${encodeURIComponent(id)}/history`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.trails() });
    },
  });

  const restart = (): void => {
    setStep(1);
    setEmail('');
    setEmailTried(false);
    setConsent(false);
    setConsentTried(false);
    setBlocked(false);
    setSessionId(null);
    start.reset();
    deleteTrail.reset();
  };

  const header = (
    <PageHeader
      title="Share my location"
      description="Share one of your own devices with one person you name, for a fixed time. You can stop at any moment."
    />
  );
  const side = (
    <div className="grid gap-3">
      <Card>
        <CardHeader title="How sharing works" />
        <ul className="grid gap-2.5 text-sm">
          <li>
            <b className="block">Both of you agree</b>
            <span className="text-muted">
              You confirm, then the viewer accepts. Nothing is sent before that.
            </span>
          </li>
          <li>
            <b className="block">It always ends</b>
            <span className="text-muted">
              At the time you chose, or sooner if either of you stops.
            </span>
          </li>
          <li>
            <b className="block">Only while TraceGH is open</b>
            <span className="text-muted">No background tracking, ever.</span>
          </li>
          <li>
            <b className="block">Nobody else</b>
            <span className="text-muted">Not other users, admins or moderators.</span>
          </li>
        </ul>
      </Card>
    </div>
  );

  // ---- after starting
  if (blocked) {
    return (
      <div className="grid gap-4">
        {header}
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Card>
            <div className="flex items-start gap-3">
              <MapPinOff aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-danger" />
              <div>
                <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
                  Location access is blocked
                </h2>
                <p className="mt-1 text-muted">
                  Sharing has <b className="text-text">not</b> started and no invitation was sent.
                  TraceGH only uses your browser&apos;s location, so nothing else can be shared.
                </p>
                <h3 className="mt-3 font-semibold">To allow it</h3>
                <ol className="mt-1 grid list-decimal gap-1 pl-5 text-sm">
                  <li>Click the lock icon next to the address bar.</li>
                  <li>
                    Set <b>Location</b> to <b>Allow</b>.
                  </li>
                  <li>Come back and try again.</li>
                </ol>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    onClick={() => {
                      setBlocked(false);
                      if (device) start.mutate({ device });
                    }}
                  >
                    Try again
                  </Button>
                  <Button onClick={restart}>Start over</Button>
                </div>
              </div>
            </div>
          </Card>
          {side}
        </div>
      </div>
    );
  }

  if (sessionId) {
    const s = session;
    return (
      <div className="grid gap-4">
        {header}
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Card>
            {!s ? (
              <Skeleton className="h-40" />
            ) : s.status === 'PENDING' ? (
              <div className="grid gap-3">
                <Badge tone="info" className="w-fit">
                  Pending
                </Badge>
                <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
                  Waiting for a response
                </h2>
                <p className="text-muted">
                  If a TraceGH account uses <b className="text-text">{s.viewer.email}</b>, its owner
                  now has an invitation. You&apos;ll see their name once they accept. Your location
                  isn&apos;t sent until then.
                </p>
                <p className="text-sm">
                  The invitation expires in{' '}
                  <b className="tabular-nums">{countdown(s.inviteExpiresAt, now)}</b>.
                </p>
                <div>
                  <Button
                    variant="danger-outline"
                    disabled={stopping}
                    onClick={() => {
                      stop(s);
                    }}
                  >
                    Cancel invitation
                  </Button>
                </div>
              </div>
            ) : s.status === 'ACTIVE' ? (
              <div className="grid gap-3">
                <Badge tone="ok" className="w-fit">
                  Active
                </Badge>
                <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
                  {s.viewer.displayName ?? s.viewer.email} can see your {s.device.label}
                </h2>
                <p className="text-sm text-muted">Started {formatTime(s.createdAt)}</p>
                <Inset className="grid gap-1">
                  <p className="text-2xl font-semibold tabular-nums">
                    {countdown(s.expiresAt, now)}{' '}
                    <span className="text-base font-normal text-muted">
                      left · ends {formatTime(s.expiresAt)} (Africa/Accra)
                    </span>
                  </p>
                  <p className="text-sm">
                    <span className="text-muted">Last sent </span>
                    {lastPoint
                      ? `${formatTime(lastPoint.capturedAt)} (${timeAgo(lastPoint.capturedAt, now)}) · ±${String(Math.round(lastPoint.accuracyM))} m`
                      : 'Nothing yet'}
                  </p>
                  <p className="text-sm text-muted">
                    {scopeLabel(s.historyEnabled)}
                    {s.historyEnabled ? ' · kept 7 days' : ''}
                  </p>
                </Inset>
                <Banner tone="info" icon={Clock}>
                  Keep this tab open. If you close TraceGH, {s.viewer.displayName ?? 'your viewer'}{' '}
                  sees your last point marked &ldquo;not live&rdquo;.
                </Banner>
                <div>
                  <Button
                    variant="danger"
                    disabled={stopping}
                    onClick={() => {
                      stop(s);
                    }}
                  >
                    Stop sharing now
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-3">
                <h2
                  ref={headingRef}
                  tabIndex={-1}
                  className="flex items-center gap-2 text-lg font-semibold outline-none"
                >
                  <CircleCheck aria-hidden="true" className="size-5 text-primary-fg" />
                  Sharing stopped
                </h2>
                <p className="text-muted">
                  {s.endedAt ? `The share ended at ${formatTime(s.endedAt)}. ` : ''}
                  {s.viewer.displayName ?? 'Your viewer'} can no longer see your location, and their
                  view was cleared immediately.
                  {s.historyEnabled && !deleteTrail.isSuccess
                    ? ' This session’s trail is kept for 7 days.'
                    : ''}
                </p>
                {deleteTrail.isSuccess ? <Banner tone="ok">The trail was deleted.</Banner> : null}
                {deleteTrail.isError ? (
                  <PanelError error={deleteTrail.error} title="Couldn't delete the trail." />
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {s.historyEnabled && !deleteTrail.isSuccess ? (
                    <Button
                      variant="danger-outline"
                      disabled={deleteTrail.isPending}
                      onClick={() => {
                        deleteTrail.mutate(s.id);
                      }}
                    >
                      Delete it now
                    </Button>
                  ) : null}
                  <Button onClick={restart}>Share again</Button>
                  <Link href="/live" className={buttonVariants()}>
                    Go to Live Tracking
                  </Link>
                </div>
              </div>
            )}
          </Card>
          {s ? (
            <Card>
              <CardHeader title="Summary" />
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-muted">Device</dt>
                <dd className="text-right font-semibold">{s.device.label}</dd>
                <dt className="text-muted">Viewer</dt>
                <dd className="text-right font-semibold break-all">
                  {s.viewer.displayName ?? s.viewer.email}
                </dd>
                <dt className="text-muted">Scope</dt>
                <dd className="text-right font-semibold">{scopeLabel(s.historyEnabled)}</dd>
                <dt className="text-muted">Trail kept</dt>
                <dd className="text-right font-semibold">{s.historyEnabled ? '7 days' : 'No'}</dd>
                <dt className="text-muted">Ends</dt>
                <dd className="text-right font-semibold">{formatDateTime(s.expiresAt)}</dd>
              </dl>
            </Card>
          ) : (
            side
          )}
        </div>
      </div>
    );
  }

  // ---- the four steps
  return (
    <div className="grid gap-4">
      {header}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <ol className="mb-4 flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label="Steps">
            {(['Device', 'Viewer', 'Time and scope', 'Review and consent'] as const).map(
              (label, i) => {
                const n = (i + 1) as Step;
                return (
                  <li
                    key={label}
                    aria-current={step === n ? 'step' : undefined}
                    className={cn(
                      'flex items-center gap-2',
                      step === n ? 'font-semibold' : 'text-muted',
                    )}
                  >
                    <span
                      className={cn(
                        'grid size-6 place-items-center rounded-full',
                        step === n
                          ? 'bg-primary text-white'
                          : step > n
                            ? 'bg-primary/20 text-primary-fg'
                            : 'border border-border',
                      )}
                    >
                      {n}
                    </span>
                    {label}
                  </li>
                );
              },
            )}
          </ol>
          {step === 1 ? (
            devices.isPending ? (
              <Skeleton className="h-32" />
            ) : devices.isError ? (
              <PanelError
                error={devices.error}
                title="Couldn't load your devices."
                onRetry={() => void devices.refetch()}
              />
            ) : enrolled.length === 0 ? (
              <EmptyState
                icon={Smartphone}
                title="Enroll a device first"
                actions={
                  <Link href="/devices" className={buttonVariants({ variant: 'primary' })}>
                    Enroll this device
                  </Link>
                }
              >
                You can only share the location of a device you own and have enrolled in TraceGH.
                Enrolling takes a minute and uses a one-time code.
              </EmptyState>
            ) : (
              <fieldset className="grid gap-3">
                <legend>
                  <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
                    Which of your devices?
                  </h2>
                </legend>
                <p className="text-sm text-muted">
                  Only devices you enrolled appear here. Location comes from the device&apos;s
                  browser while TraceGH is open.
                </p>
                {enrolled.map((d) => (
                  <label
                    key={d.id}
                    className="flex cursor-pointer items-start gap-3 rounded-md border border-border bg-inset p-3 has-checked:border-accent-fg has-focus-visible:outline-2 has-focus-visible:outline-accent-fg"
                  >
                    <input
                      type="radio"
                      name="device"
                      className="mt-1 size-4 accent-primary"
                      checked={device?.id === d.id}
                      onChange={() => {
                        setDeviceId(d.id);
                      }}
                    />
                    <span>
                      <b className="block">
                        {d.label}
                        {d.isThisDevice ? ' · this device' : ''}
                      </b>
                      <span className="text-sm text-muted">
                        {[
                          d.platformLabel,
                          d.enrolledAt ? `enrolled ${formatDate(d.enrolledAt)}` : null,
                          d.isThisDevice
                            ? 'last seen now'
                            : d.lastSeenAt
                              ? `last seen ${timeAgo(d.lastSeenAt, now)}`
                              : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </label>
                ))}
                {revoked.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-start gap-3 rounded-md border border-border p-3 text-muted opacity-70"
                  >
                    <input
                      type="radio"
                      disabled
                      className="mt-1 size-4"
                      aria-label={`${d.label}, revoked`}
                    />
                    <span>
                      <b className="block">{d.label}</b>
                      <span className="text-sm">
                        {d.revokedAt ? `Revoked ${formatDate(d.revokedAt)} · ` : ''}can&apos;t share
                      </span>
                    </span>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    onClick={() => {
                      setStep(2);
                    }}
                  >
                    Continue
                  </Button>
                  <Link href="/devices" className={buttonVariants({ variant: 'ghost' })}>
                    Enroll another device
                  </Link>
                </div>
              </fieldset>
            )
          ) : step === 2 ? (
            <form
              noValidate
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                setEmailTried(true);
                if (!emailInvalid) setStep(3);
              }}
            >
              <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
                Who can see it?
              </h2>
              <p className="text-sm text-muted">
                Enter the email of their TraceGH account. Only this one person will be able to see
                your location. For privacy, we don&apos;t confirm whether an account exists:
                you&apos;ll see their name only after they accept.
              </p>
              <Field
                label="Viewer's TraceGH email"
                hint="If an account uses this email, its owner gets an invitation in TraceGH. If not, the invitation simply expires. We don't send emails in this demo."
                error={
                  emailTried && emailInvalid
                    ? "Enter a valid email address that isn't your own."
                    : undefined
                }
              >
                <Input
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                  }}
                />
              </Field>
              <div className="flex gap-2">
                <Button
                  onClick={() => {
                    setStep(1);
                  }}
                >
                  Back
                </Button>
                <Button type="submit" variant="primary">
                  Continue
                </Button>
              </div>
            </form>
          ) : step === 3 ? (
            <div className="grid gap-4">
              <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
                For how long, and what can they see?
              </h2>
              <div className="grid gap-1.5">
                <span className="text-sm font-semibold">Duration</span>
                <Segmented<string>
                  label="Duration"
                  value={String(duration)}
                  onValueChange={(v) => {
                    const minutes = SHARING_DURATION_MINUTES.find((m) => String(m) === v);
                    if (minutes) setDuration(minutes);
                  }}
                  options={SHARING_DURATION_MINUTES.map((m) => ({
                    value: String(m),
                    label: durationLabel(m),
                  }))}
                />
              </div>
              <fieldset className="grid gap-2">
                <legend className="mb-1.5 text-sm font-semibold">Scope</legend>
                {[
                  {
                    v: false,
                    t: 'Live only',
                    d: 'They see your latest position. Nothing is kept after the session.',
                  },
                  {
                    v: true,
                    t: 'Live plus history',
                    d: 'They can also see your trail for this session. The trail is kept for 7 days so you can review it, and you can delete it any time in Location History.',
                  },
                ].map((o) => (
                  <label
                    key={o.t}
                    className="flex cursor-pointer items-start gap-3 rounded-md border border-border bg-inset p-3 has-checked:border-accent-fg has-focus-visible:outline-2 has-focus-visible:outline-accent-fg"
                  >
                    <input
                      type="radio"
                      name="scope"
                      className="mt-1 size-4 accent-primary"
                      checked={history === o.v}
                      onChange={() => {
                        setHistory(o.v);
                      }}
                    />
                    <span>
                      <b className="block">{o.t}</b>
                      <span className="text-sm text-muted">{o.d}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <div className="flex gap-2">
                <Button
                  onClick={() => {
                    setStep(2);
                  }}
                >
                  Back
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    setStep(4);
                  }}
                >
                  Review and confirm
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-4">
              <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
                Review and confirm
              </h2>
              <Inset className="grid gap-2 text-sm">
                <p className="font-semibold">In plain words</p>
                <ul className="grid list-disc gap-1 pl-5">
                  <li>
                    The account at <b>{email.trim()}</b> will see where your <b>{device?.label}</b>{' '}
                    is for <b>{durationLabel(duration)}</b>, after its owner accepts.
                  </li>
                  <li>
                    {history
                      ? "They'll see your live position and this session's trail. The trail is kept for 7 days."
                      : "They'll see your live position only. Nothing is kept after the session."}
                  </li>
                  <li>
                    Location is sent only while TraceGH is open on{' '}
                    {device?.isThisDevice ? 'this device' : 'that device'}. Nothing is sent in the
                    background.
                  </li>
                  <li>
                    You can stop at any moment with <b>Stop sharing</b>, on every screen.
                  </li>
                  <li>Admins and moderators can&apos;t see your location.</li>
                </ul>
              </Inset>
              <Checkbox
                label={`I understand and agree to share my location with the account at ${email.trim()} on these terms.`}
                checked={consent}
                aria-invalid={consentTried && !consent ? true : undefined}
                onChange={(e) => {
                  setConsent(e.target.checked);
                }}
              />
              {consentTried && !consent ? (
                <Banner tone="error">Tick the box to agree before starting.</Banner>
              ) : null}
              {device?.isThisDevice ? (
                <Banner
                  tone="info"
                  icon={LocateFixed}
                  title="Your browser will ask for your location"
                >
                  Choose <b>Allow</b> so TraceGH can read this device&apos;s position. If you block
                  it, sharing won&apos;t start. There&apos;s no other way to get your location.
                </Banner>
              ) : null}
              {start.isError ? (
                <PanelError error={start.error} title="Sharing didn't start." />
              ) : null}
              <div className="flex gap-2">
                <Button
                  onClick={() => {
                    setStep(3);
                  }}
                >
                  Back
                </Button>
                <Button
                  variant="primary"
                  disabled={start.isPending || !device}
                  onClick={() => {
                    setConsentTried(true);
                    if (consent && device) start.mutate({ device });
                  }}
                >
                  {start.isPending ? 'Starting…' : 'Start sharing'}
                </Button>
              </div>
            </div>
          )}
        </Card>
        {side}
      </div>
    </div>
  );
}
