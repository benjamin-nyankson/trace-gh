'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DEVICE_LIMITS } from '@tracegh/constants';
import type { DeviceDto, DeviceEnrollmentChallengeDto } from '@tracegh/types';
import { coarseUserAgentLabel } from '@tracegh/validators';
import { KeyRound, Laptop, Pencil, Plus, ShieldOff, Smartphone, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { PanelError } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiRequestError, api, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { looksLikePhoneNumber, useEnrollThisDevice } from '@/lib/devices';
import { formatDate, formatDateTime, formatShort } from '@/lib/format';
import { useDevices } from '@/lib/queries';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/cn';

const STALE_DAYS = 7;

function labelError(label: string): string | null {
  const t = label.trim();
  if (t.length === 0) return 'Enter a name for this device.';
  if (looksLikePhoneNumber(t)) return "Don't use a phone number as the name.";
  return null;
}

/** Approved screen 12. */
export function DevicesScreen(): ReactNode {
  const devices = useDevices();
  const [notice, setNotice] = useState<{ title: string; body: string } | null>(null);
  const [renaming, setRenaming] = useState<DeviceDto | null>(null);
  const [revoking, setRevoking] = useState<DeviceDto | null>(null);
  const now = useNow(60_000);
  const list = devices.data ?? [];
  const active = list.filter((d) => d.status !== 'REVOKED');
  const revoked = list.filter((d) => d.status === 'REVOKED');
  const thisEnrolled = list.some((d) => d.isThisDevice && d.status === 'ENROLLED');

  return (
    <div className="grid gap-4">
      <PageHeader
        title="My devices"
        description="Only devices you enroll can share their location, and only with people you choose. You can revoke a device at any time."
      />
      {notice ? (
        <Banner tone="ok" title={notice.title}>
          {notice.body}
        </Banner>
      ) : null}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader
            title="Your devices"
            description="Times in Africa/Accra. “Last seen” is the last time the device opened TraceGH."
          />
          {devices.isPending ? (
            <div className="grid gap-2" aria-busy="true" aria-label="Loading devices">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          ) : devices.isError ? (
            <PanelError
              error={devices.error}
              title="Couldn't load your devices."
              onRetry={() => void devices.refetch()}
            />
          ) : active.length === 0 && revoked.length === 0 ? (
            <EmptyState icon={Smartphone} title="No devices enrolled">
              Enroll the phone or computer you&apos;re using now to share its location. Nothing is
              shared just by enrolling.
            </EmptyState>
          ) : (
            <ul className="grid gap-2">
              {[...active, ...revoked].map((d) => {
                const stale =
                  d.status === 'ENROLLED' &&
                  d.lastSeenAt !== null &&
                  now - new Date(d.lastSeenAt).getTime() > STALE_DAYS * 86_400_000;
                const Icon = /Windows|macOS|Linux|ChromeOS/.test(d.platformLabel ?? '')
                  ? Laptop
                  : Smartphone;
                return (
                  <li
                    key={d.id}
                    className={cn(
                      'grid gap-2 rounded-md border border-border bg-inset p-3 sm:grid-cols-[36px_minmax(0,1fr)_auto] sm:items-center',
                      d.status === 'REVOKED' && 'opacity-75',
                    )}
                  >
                    <span className="grid size-9 place-items-center rounded-[10px] border border-border bg-surface text-muted max-sm:hidden">
                      <Icon aria-hidden="true" className="size-4.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <b className="font-semibold">{d.label}</b>
                        {d.isThisDevice && d.status !== 'REVOKED' ? (
                          <Badge tone="info">This device</Badge>
                        ) : null}
                        {d.status === 'PENDING' ? (
                          <Badge tone="warn">Waiting for code</Badge>
                        ) : null}
                        {d.status === 'REVOKED' ? <Badge>Revoked</Badge> : null}
                        {stale ? (
                          <Badge tone="warn">
                            Not seen for{' '}
                            {Math.floor((now - new Date(d.lastSeenAt ?? 0).getTime()) / 86_400_000)}{' '}
                            days
                          </Badge>
                        ) : null}
                        {d.sharingWith.length > 0 ? (
                          <Badge tone="ok">Sharing with {d.sharingWith.join(', ')}</Badge>
                        ) : null}
                      </div>
                      <p className="text-sm text-muted">
                        {[
                          d.platformLabel,
                          d.status === 'REVOKED' && d.revokedAt
                            ? `Revoked ${formatShort(d.revokedAt)}`
                            : null,
                          d.enrolledAt
                            ? `Enrolled ${formatDate(d.enrolledAt)}`
                            : `Added ${formatDate(d.createdAt)}`,
                          d.status === 'ENROLLED'
                            ? d.isThisDevice
                              ? 'Last seen now'
                              : d.lastSeenAt
                                ? `Last seen ${formatDateTime(d.lastSeenAt)}`
                                : 'Not seen yet'
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    {d.status !== 'REVOKED' ? (
                      <div className="flex flex-wrap gap-2">
                        {stale ? (
                          <Link
                            href={`/devices/${encodeURIComponent(d.id)}/lost`}
                            className={buttonVariants({ size: 'sm' })}
                          >
                            <TriangleAlert aria-hidden="true" />
                            Lost?
                          </Link>
                        ) : null}
                        <Button
                          size="sm"
                          onClick={() => {
                            setRenaming(d);
                          }}
                        >
                          <Pencil aria-hidden="true" />
                          Rename
                        </Button>
                        <Button
                          size="sm"
                          variant="danger-outline"
                          onClick={() => {
                            setRevoking(d);
                          }}
                        >
                          <ShieldOff aria-hidden="true" />
                          Revoke
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <div className="grid gap-3">
          <AddDeviceCard thisEnrolled={thisEnrolled} />
          <Card>
            <CardHeader title="About devices" />
            <ul className="grid gap-2.5 text-sm">
              <li>
                <b className="block">Your own devices only</b>
                <span className="text-muted">
                  You can&apos;t enroll someone else&apos;s phone. Each device must be signed in to
                  your account.
                </span>
              </li>
              <li>
                <b className="block">Browser location only</b>
                <span className="text-muted">
                  A device shares only while TraceGH is open on it, after its browser allows
                  location.
                </span>
              </li>
              <li>
                <b className="block">Revoking stops everything</b>
                <span className="text-muted">
                  Active shares from that device end at once. Its trails stay until they expire, or
                  until you delete them.
                </span>
              </li>
            </ul>
          </Card>
        </div>
      </div>
      {renaming ? (
        <RenameDialog
          device={renaming}
          onClose={() => {
            setRenaming(null);
          }}
        />
      ) : null}
      {revoking ? (
        <RevokeDialog
          device={revoking}
          onClose={() => {
            setRevoking(null);
          }}
          onDone={(d) => {
            setRevoking(null);
            setNotice({
              title: `${d.label} was revoked.`,
              body:
                d.sharingWith.length > 0
                  ? `Its share with ${d.sharingWith.join(', ')} stopped and their view was cleared. To use this device again, enroll it again.`
                  : 'It can no longer share its location. To use this device again, enroll it again.',
            });
          }}
        />
      ) : null}
    </div>
  );
}

function AddDeviceCard({ thisEnrolled }: { thisEnrolled: boolean }): ReactNode {
  const queryClient = useQueryClient();
  const enrollHere = useEnrollThisDevice();
  const [mode, setMode] = useState<'idle' | 'name' | 'code' | 'redeem'>('idle');
  const [label, setLabel] = useState('');
  const [tried, setTried] = useState(false);
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<DeviceEnrollmentChallengeDto | null>(null);
  const detected =
    typeof navigator === 'undefined' ? null : coarseUserAgentLabel(navigator.userAgent);
  const now = useNow(1000);
  const createCode = useMutation({
    mutationFn: (name: string) =>
      apiData<DeviceEnrollmentChallengeDto>('/devices', { method: 'POST', body: { label: name } }),
    onSuccess: (c) => {
      setChallenge(c);
      void queryClient.invalidateQueries({ queryKey: keys.devices() });
    },
  });
  const redeem = useMutation({
    mutationFn: () =>
      apiData<DeviceDto>('/devices/enroll', {
        method: 'POST',
        body: { code, ...(label.trim() ? { label: label.trim() } : {}) },
      }),
    onSuccess: () => {
      setMode('idle');
      setCode('');
      setLabel('');
      void queryClient.invalidateQueries({ queryKey: keys.devices() });
    },
  });
  const error = tried ? labelError(label) : null;
  const left = challenge
    ? Math.max(0, Math.floor((new Date(challenge.codeExpiresAt).getTime() - now) / 1000))
    : 0;
  const expired = challenge !== null && left === 0;
  const reset = (): void => {
    setMode('idle');
    setLabel('');
    setTried(false);
    setChallenge(null);
    enrollHere.reset();
    createCode.reset();
    redeem.reset();
  };

  return (
    <Card>
      <CardHeader title="Add a device" description="Enrolling never shares anything by itself." />
      {mode === 'idle' ? (
        <div className="grid gap-2">
          {thisEnrolled ? null : (
            <Button
              variant="primary"
              onClick={() => {
                setMode('name');
              }}
            >
              <Plus aria-hidden="true" />
              Enroll this device
            </Button>
          )}
          <Button
            onClick={() => {
              setMode('code');
            }}
          >
            <KeyRound aria-hidden="true" />
            Enroll another device with a code
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setMode('redeem');
            }}
          >
            I have a code
          </Button>
        </div>
      ) : mode === 'name' ? (
        <form
          noValidate
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (!labelError(label))
              enrollHere.mutate(label.trim(), {
                onSuccess: () => {
                  setMode('idle');
                },
              });
          }}
        >
          <Field
            label="Name this device"
            hint="Shown to people you share with. Up to 40 characters. Don't use your phone number."
            error={error ?? undefined}
          >
            <Input
              value={label}
              maxLength={DEVICE_LIMITS.labelMaxLength}
              placeholder="Galaxy A14"
              onChange={(e) => {
                setLabel(e.target.value);
              }}
            />
          </Field>
          <p className="text-xs text-muted">
            {detected ? `Detected: ${detected}. ` : ''}TraceGH stores the name, browser type and
            dates. No phone number, IMEI or hardware ID.
          </p>
          {enrollHere.isError ? (
            <PanelError error={enrollHere.error} title="Couldn't enroll this device." />
          ) : null}
          <div className="flex gap-2">
            <Button type="submit" variant="primary" disabled={enrollHere.isPending}>
              {enrollHere.isPending ? 'Enrolling…' : 'Enroll'}
            </Button>
            <Button onClick={reset}>Cancel</Button>
          </div>
        </form>
      ) : mode === 'code' ? (
        challenge ? (
          expired ? (
            <div className="grid gap-3">
              <Banner tone="warn" title="This code expired.">
                Codes last 10 minutes and work once. Get a new one to continue.
              </Banner>
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  onClick={() => {
                    setChallenge(null);
                    createCode.mutate(label.trim());
                  }}
                >
                  Get a new code
                </Button>
                <Button onClick={reset}>Cancel</Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-3">
              <Inset className="text-center">
                <p
                  className="font-mono text-3xl font-semibold tracking-[0.2em]"
                  aria-label={`Code ${challenge.code.split('').join(' ')}`}
                >
                  {challenge.code.slice(0, 3)}·{challenge.code.slice(3)}
                </p>
                <p className="mt-1 text-sm text-muted">
                  One use only · Expires in{' '}
                  <span className="tabular-nums">
                    {String(Math.floor(left / 60)).padStart(2, '0')}:
                    {String(left % 60).padStart(2, '0')}
                  </span>
                </p>
              </Inset>
              <ol className="grid list-decimal gap-1 pl-5 text-sm">
                <li>
                  On the other device, sign in to <b>your</b> TraceGH account.
                </li>
                <li>
                  Open <b>My devices</b> and choose <b>I have a code</b>.
                </li>
                <li>Enter the code and name the device.</li>
              </ol>
              <Banner tone="warn">
                Never give this code to anyone. It only works on a device signed in to your own
                account.
              </Banner>
              <Button onClick={reset}>Cancel code</Button>
            </div>
          )
        ) : (
          <form
            noValidate
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              setTried(true);
              if (!labelError(label)) createCode.mutate(label.trim());
            }}
          >
            <p className="text-sm text-muted">
              Use this to add a device you&apos;re not using right now.
            </p>
            <Field
              label="Name the other device"
              hint="Up to 40 characters. Don't use your phone number."
              error={error ?? undefined}
            >
              <Input
                value={label}
                maxLength={DEVICE_LIMITS.labelMaxLength}
                onChange={(e) => {
                  setLabel(e.target.value);
                }}
              />
            </Field>
            {createCode.isError ? (
              <PanelError error={createCode.error} title="Couldn't create a code." />
            ) : null}
            <div className="flex gap-2">
              <Button type="submit" variant="primary" disabled={createCode.isPending}>
                Get a code
              </Button>
              <Button onClick={reset}>Cancel</Button>
            </div>
          </form>
        )
      ) : (
        <form
          noValidate
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim().length >= DEVICE_LIMITS.codeLength) redeem.mutate();
          }}
        >
          <p className="text-sm text-muted">
            Got a code from another device signed in to your account? Enter it here to enroll this
            one.
          </p>
          <Field
            label="Enrollment code"
            error={
              redeem.error instanceof ApiRequestError &&
              redeem.error.code === 'ENROLLMENT_CODE_INVALID'
                ? 'That code is wrong or has expired. Codes last 10 minutes and work once.'
                : undefined
            }
          >
            <Input
              value={code}
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={16}
              className="font-mono tracking-[0.15em] uppercase"
              onChange={(e) => {
                setCode(e.target.value);
              }}
            />
          </Field>
          <Field label="Name this device" optional hint="Leave empty to keep the name you gave it.">
            <Input
              value={label}
              maxLength={DEVICE_LIMITS.labelMaxLength}
              onChange={(e) => {
                setLabel(e.target.value);
              }}
            />
          </Field>
          {redeem.isError &&
          !(
            redeem.error instanceof ApiRequestError &&
            redeem.error.code === 'ENROLLMENT_CODE_INVALID'
          ) ? (
            <PanelError error={redeem.error} title="Couldn't enroll this device." />
          ) : null}
          <div className="flex gap-2">
            <Button type="submit" variant="primary" disabled={redeem.isPending}>
              Enroll
            </Button>
            <Button onClick={reset}>Cancel</Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function RenameDialog({ device, onClose }: { device: DeviceDto; onClose: () => void }): ReactNode {
  const queryClient = useQueryClient();
  const [label, setLabel] = useState(device.label);
  const [tried, setTried] = useState(false);
  const rename = useMutation({
    mutationFn: () =>
      apiData<DeviceDto>(`/devices/${encodeURIComponent(device.id)}`, {
        method: 'PATCH',
        body: { label: label.trim() },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.devices() });
      onClose();
    },
  });
  const error = tried ? labelError(label) : null;
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent
        title={`Rename ${device.label}`}
        footer={
          <>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button
              variant="primary"
              disabled={rename.isPending}
              onClick={() => {
                setTried(true);
                if (!labelError(label)) rename.mutate();
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Field
          label="Device name"
          hint="Shown to people you share with. Up to 40 characters."
          error={error ?? undefined}
        >
          <Input
            value={label}
            maxLength={DEVICE_LIMITS.labelMaxLength}
            onChange={(e) => {
              setLabel(e.target.value);
            }}
          />
        </Field>
        {rename.isError ? (
          <PanelError error={rename.error} title="Couldn't rename the device." />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function RevokeDialog({
  device,
  onClose,
  onDone,
}: {
  device: DeviceDto;
  onClose: () => void;
  onDone: (d: DeviceDto) => void;
}): ReactNode {
  const queryClient = useQueryClient();
  const revoke = useMutation({
    mutationFn: () => api(`/devices/${encodeURIComponent(device.id)}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.devices() });
      void queryClient.invalidateQueries({ queryKey: keys.sharing() });
      onDone(device);
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent
        title={`Revoke ${device.label}?`}
        description="This device will no longer be able to share its location."
        footer={
          <>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button
              variant="danger"
              disabled={revoke.isPending}
              onClick={() => {
                revoke.mutate();
              }}
            >
              Revoke device
            </Button>
          </>
        }
      >
        <ul className="grid list-disc gap-1 pl-5 text-sm">
          {device.sharingWith.length > 0 ? (
            <li>
              <b>Your share with {device.sharingWith.join(', ')} stops now</b>, and their view is
              cleared.
            </li>
          ) : device.openSessionCount > 0 ? (
            <li>
              <b>Its open shares end now.</b>
            </li>
          ) : null}
          <li>
            Trails from this device stay in Location History until they expire. You can delete them
            there.
          </li>
          {device.isThisDevice ? (
            <li>
              You&apos;re using this device now. You&apos;ll stay signed in, but it can&apos;t share
              again until you enroll it again.
            </li>
          ) : null}
        </ul>
        {revoke.isError ? (
          <PanelError error={revoke.error} title="Couldn't revoke the device." />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
