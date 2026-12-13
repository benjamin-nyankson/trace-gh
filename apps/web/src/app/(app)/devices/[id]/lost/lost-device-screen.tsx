'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LOST_DEVICE_LIMITS, OFFICIAL_RECOVERY_SERVICES } from '@tracegh/constants';
import type { DeviceRecoveryDto, LostDeviceExportDto, LostDeviceIncidentDto } from '@tracegh/types';
import { ExternalLink, FileDown, MapPinOff, NotebookPen, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GhanaMap } from '@/components/map/ghana-map';
import { PageHeader } from '@/components/shell/page-header';
import { PanelError, isNotFound } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { formatDate, formatDateTime, formatTime, timeAgo } from '@/lib/format';
import { useDevices } from '@/lib/queries';
import { useNow } from '@/lib/use-now';

const TIMELINE: Record<LostDeviceIncidentDto['timeline'][number]['type'], string> = {
  LAST_POINT: 'Last point recorded by TraceGH',
  LAST_SEEN: 'Last seen in TraceGH',
  OPENED: 'Incident opened',
  RESOLVED: 'Marked resolved',
};

/** Approved screen 13. */
export function LostDeviceScreen({ deviceId }: { deviceId: string }): ReactNode {
  const router = useRouter();
  const devices = useDevices();
  const now = useNow(60_000);
  const recovery = useQuery({
    queryKey: keys.deviceRecovery(deviceId),
    queryFn: ({ signal }) =>
      apiData<DeviceRecoveryDto>(`/devices/${encodeURIComponent(deviceId)}/recovery`, { signal }),
  });
  const incidents = useQuery({
    queryKey: keys.lostDevices(),
    queryFn: ({ signal }) => apiData<LostDeviceIncidentDto[]>('/lost-devices', { signal }),
  });
  const incident = incidents.data?.find((i) => i.device.id === deviceId) ?? null;
  const own = (devices.data ?? []).filter((d) => d.status !== 'PENDING');
  const r = recovery.data;
  const last = r?.lastPoint;
  const point = last?.state === 'AVAILABLE' ? last.point : null;

  return (
    <div className="grid gap-4">
      <PageHeader
        title="Lost device"
        description="What TraceGH last recorded for one of your own devices, plus the official tools that can actually find, lock or erase it."
      />
      <Banner tone="info" icon={TriangleAlert} title="TraceGH can't locate a device right now.">
        It only knows what the device sent while TraceGH was open and sharing. For a live position,
        use your phone maker&apos;s official service below.
      </Banner>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-3">
          <Card>
            <CardHeader
              title="Which device?"
              description="Only your own enrolled devices are listed."
              actions={
                incident ? (
                  <Badge tone={incident.status === 'OPEN' ? 'warn' : 'ok'}>
                    {incident.status === 'OPEN' ? 'Incident open' : 'Resolved'}
                  </Badge>
                ) : null
              }
            />
            <Field label="Device">
              <Select
                value={deviceId}
                onChange={(e) => {
                  router.replace(`/devices/${encodeURIComponent(e.target.value)}/lost`);
                }}
                disabled={devices.isPending}
              >
                {own.length === 0 ? <option value={deviceId}>Loading…</option> : null}
                {own.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                    {d.platformLabel ? ` · ${d.platformLabel}` : ''}
                    {d.status === 'REVOKED' ? ' (revoked)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            {recovery.isPending ? (
              <Skeleton className="mt-3 h-20" />
            ) : recovery.isError ? (
              <PanelError
                className="mt-3"
                error={recovery.error}
                title={
                  isNotFound(recovery.error)
                    ? 'That device isn’t one of yours.'
                    : 'Couldn’t load what TraceGH recorded.'
                }
                onRetry={() => void recovery.refetch()}
              />
            ) : r ? (
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <Inset>
                  <p className="text-sm text-muted">Last seen in TraceGH</p>
                  <p className="font-semibold">
                    {r.device.lastSeenAt ? formatDateTime(r.device.lastSeenAt) : 'Never'}
                  </p>
                  <p className="text-xs text-muted">
                    {r.device.lastSeenAt ? timeAgo(r.device.lastSeenAt, now) : '—'}
                  </p>
                </Inset>
                <Inset>
                  <p className="text-sm text-muted">Last recorded point</p>
                  {last?.state === 'AVAILABLE' && point ? (
                    <>
                      <p className="font-semibold">{formatDateTime(point.capturedAt)}</p>
                      <p className="text-xs text-muted">
                        ±{Math.round(point.accuracyM)} m · kept until{' '}
                        {last.keptUntil ? formatDate(last.keptUntil) : '—'}
                      </p>
                    </>
                  ) : last?.state === 'EXPIRED' ? (
                    <>
                      <p className="font-semibold">Deleted</p>
                      <p className="text-xs text-muted">
                        Passed the {r.retentionHours / 24}-day limit
                        {last.removedAt ? ` on ${formatDate(last.removedAt)}` : ''}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold">None</p>
                      <p className="text-xs text-muted">No history was kept</p>
                    </>
                  )}
                </Inset>
                <Inset>
                  <p className="text-sm text-muted">Active shares</p>
                  <p className="font-semibold">
                    {r.device.sharingWith.length > 0 ? r.device.sharingWith.join(', ') : 'None'}
                  </p>
                  <p className="text-xs text-muted">
                    {r.device.openSessionCount > 0
                      ? 'Sharing while TraceGH is open on it'
                      : 'Nothing is being sent'}
                  </p>
                </Inset>
              </div>
            ) : null}
          </Card>
          <Card className="p-0">
            <CardHeader
              className="mb-0 px-4 pt-3.5 pb-3"
              title="Last recorded location"
              description="From your own sharing history. Not live, and it may be out of date."
            />
            {point ? (
              <>
                <GhanaMap
                  label="Map of Ghana with the device's last recorded point"
                  className="m-3 mt-0 h-80"
                  points={[
                    {
                      id: deviceId,
                      latitude: point.latitude,
                      longitude: point.longitude,
                      accuracyM: point.accuracyM,
                      stale: true,
                      kind: 'mine',
                    },
                  ]}
                  fitKey={`${deviceId}-${point.capturedAt}`}
                />
                <p className="px-4 pb-3 text-sm text-muted">
                  Recorded {formatDateTime(point.capturedAt)} (±{Math.round(point.accuracyM)} m).
                  The device may have moved since.
                </p>
              </>
            ) : last?.state === 'EXPIRED' ? (
              <EmptyState icon={MapPinOff} title="The last recorded point was deleted">
                Points are kept for {r ? r.retentionHours / 24 : 7} days. The last point was removed
                {last.removedAt ? ` on ${formatDate(last.removedAt)}` : ''} and can&apos;t be
                recovered.
              </EmptyState>
            ) : recovery.isSuccess ? (
              <EmptyState icon={MapPinOff} title="No recorded location">
                This device only shared &ldquo;Live only&rdquo;, or never shared, so TraceGH kept no
                points. Use the official tools to find it.
              </EmptyState>
            ) : (
              <Skeleton className="m-3 mt-0 h-60" />
            )}
          </Card>
          <IncidentCard
            deviceId={deviceId}
            incident={incident}
            loading={incidents.isPending}
            error={incidents.error}
            hasPoint={point !== null}
            pointAt={point?.capturedAt ?? null}
          />
        </div>
        <div className="grid gap-3">
          <Card>
            <CardHeader
              title="Find, lock or erase it"
              description="Official services from the device maker. They open in a new tab."
            />
            <ul className="grid gap-2">
              {OFFICIAL_RECOVERY_SERVICES.map((s) => (
                <li key={s.id}>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center gap-3 rounded-md border border-border bg-inset p-3 no-underline hover:border-border-strong"
                  >
                    <span className="min-w-0 flex-1">
                      <b className="block text-text">{s.name}</b>
                      <span className="text-sm text-muted">{s.covers}</span>
                    </span>
                    <ExternalLink aria-hidden="true" className="size-4 text-muted" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Also worth doing" />
            <ul className="grid list-disc gap-1.5 pl-5 text-sm">
              <li>Ask your mobile network to block the SIM if the device had one.</li>
              <li>Report a theft to the police and note the reference here.</li>
              <li>Change passwords for accounts that were signed in on it.</li>
              <li>
                <b>Stop it sharing in TraceGH.</b> Revoke the device so nobody can use it to share
                your location.
              </li>
            </ul>
            <Link href="/devices" className={buttonVariants({ size: 'sm', className: 'mt-3' })}>
              Revoke in My devices
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}

function IncidentCard({
  deviceId,
  incident,
  loading,
  error,
  hasPoint,
  pointAt,
}: {
  deviceId: string;
  incident: LostDeviceIncidentDto | null;
  loading: boolean;
  error: Error | null;
  hasPoint: boolean;
  pointAt: string | null;
}): ReactNode {
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState(incident?.notes ?? '');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const [resolution, setResolution] = useState('');
  const [exporting, setExporting] = useState(false);
  const [includeLocation, setIncludeLocation] = useState(false);
  const [doc, setDoc] = useState<LostDeviceExportDto | null>(null);
  const [lastIncidentId, setLastIncidentId] = useState(incident?.id ?? null);
  if ((incident?.id ?? null) !== lastIncidentId) {
    setLastIncidentId(incident?.id ?? null);
    setNotes(incident?.notes ?? '');
  }
  const store = (data: LostDeviceIncidentDto): void => {
    queryClient.setQueryData<LostDeviceIncidentDto[]>(keys.lostDevices(), (old) => [
      data,
      ...(old ?? []).filter((i) => i.id !== data.id),
    ]);
  };
  const start = useMutation({
    mutationFn: () =>
      apiData<LostDeviceIncidentDto>('/lost-devices', { method: 'POST', body: { deviceId } }),
    onSuccess: store,
  });
  const update = useMutation({
    mutationFn: (body: {
      notes?: string | null;
      status?: 'OPEN' | 'RESOLVED';
      resolutionNote?: string;
    }) =>
      apiData<LostDeviceIncidentDto>(`/lost-devices/${encodeURIComponent(incident?.id ?? '')}`, {
        method: 'PATCH',
        body,
      }),
    onSuccess: (data) => {
      store(data);
      setSavedAt(new Date().toISOString());
      setResolving(false);
      setResolution('');
    },
  });
  const exporter = useMutation({
    mutationFn: () =>
      apiData<LostDeviceExportDto>(
        `/lost-devices/${encodeURIComponent(incident?.id ?? '')}/export`,
        { method: 'POST', body: { includeLocation } },
      ),
    onSuccess: (data) => {
      setExporting(false);
      setDoc(data);
    },
  });
  useEffect(() => {
    if (!doc) return undefined;
    const done = (): void => {
      setDoc(null);
    };
    window.addEventListener('afterprint', done);
    const id = window.setTimeout(() => {
      window.print();
    }, 50);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('afterprint', done);
    };
  }, [doc]);

  if (loading)
    return (
      <Card>
        <Skeleton className="h-40" />
      </Card>
    );
  return (
    <Card>
      <CardHeader
        title="Incident notes"
        description="Private to you. Useful for a police report or an insurance claim."
      />
      {error ? (
        <PanelError error={error} title="Couldn't load your incidents." />
      ) : !incident ? (
        <EmptyState
          icon={NotebookPen}
          title="No incident recorded"
          actions={
            <Button
              variant="primary"
              disabled={start.isPending}
              onClick={() => {
                start.mutate();
              }}
            >
              Start an incident
            </Button>
          }
        >
          Start one to keep notes and a timeline in one place. You can export it later.
          {start.isError ? (
            <PanelError className="mt-2" error={start.error} title="Couldn't start the incident." />
          ) : null}
        </EmptyState>
      ) : (
        <div className="grid gap-3">
          <Field
            label="Notes"
            hint={`Don't include other people's names, numbers or photos. ${String(notes.length)} / ${String(LOST_DEVICE_LIMITS.notesMaxLength)}`}
          >
            <Textarea
              rows={4}
              maxLength={LOST_DEVICE_LIMITS.notesMaxLength}
              value={notes}
              disabled={incident.status === 'RESOLVED'}
              onChange={(e) => {
                setNotes(e.target.value);
              }}
              onBlur={() => {
                if ((incident.notes ?? '') !== notes)
                  update.mutate({ notes: notes.trim() || null });
              }}
            />
          </Field>
          <section>
            <h3 className="font-semibold">Timeline</h3>
            <ol className="mt-2 grid gap-2 border-l border-border pl-4 text-sm">
              {incident.timeline.map((t, i) => (
                <li key={`${t.type}-${String(i)}`}>
                  <span className="block text-xs text-muted">
                    {formatDate(t.at)} {formatTime(t.at)}
                  </span>
                  {TIMELINE[t.type]}
                  {t.note ? `: “${t.note}”` : ''}
                </li>
              ))}
            </ol>
          </section>
          {update.isError ? (
            <PanelError error={update.error} title="Couldn't save the incident." />
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            {incident.status === 'OPEN' ? (
              <Button
                onClick={() => {
                  setResolving(true);
                }}
              >
                Mark resolved
              </Button>
            ) : (
              <Button
                onClick={() => {
                  update.mutate({ status: 'OPEN' });
                }}
              >
                Reopen
              </Button>
            )}
            <Button
              onClick={() => {
                setExporting(true);
              }}
            >
              <FileDown aria-hidden="true" />
              Export incident
            </Button>
            {savedAt ? (
              <span className="text-sm text-muted" role="status">
                Saved {formatTime(savedAt)}
              </span>
            ) : null}
          </div>
        </div>
      )}
      <Dialog open={resolving} onOpenChange={setResolving}>
        <DialogContent
          title="Mark resolved?"
          description="Add a short note for your records, such as how you got it back."
          footer={
            <>
              <DialogClose asChild>
                <Button>Cancel</Button>
              </DialogClose>
              <Button
                variant="primary"
                disabled={update.isPending}
                onClick={() => {
                  update.mutate({
                    status: 'RESOLVED',
                    ...(resolution.trim() ? { resolutionNote: resolution.trim() } : {}),
                  });
                }}
              >
                Mark resolved
              </Button>
            </>
          }
        >
          <Field label="Resolution note" optional>
            <Input
              value={resolution}
              maxLength={LOST_DEVICE_LIMITS.resolutionNoteMaxLength}
              placeholder="Found, returned by the driver"
              onChange={(e) => {
                setResolution(e.target.value);
              }}
            />
          </Field>
        </DialogContent>
      </Dialog>
      <Dialog
        open={exporting}
        onOpenChange={(o) => {
          setExporting(o);
          if (!o) {
            setIncludeLocation(false);
            exporter.reset();
          }
        }}
      >
        <DialogContent
          title="Export incident"
          description="A PDF with the device name, timeline and your notes. Your browser's print dialog saves it: choose “Save as PDF”."
          footer={
            <>
              <DialogClose asChild>
                <Button>Cancel</Button>
              </DialogClose>
              <Button
                variant="primary"
                disabled={exporter.isPending}
                onClick={() => {
                  exporter.mutate();
                }}
              >
                Download PDF
              </Button>
            </>
          }
        >
          <Checkbox
            label="Include the last recorded location"
            description={
              hasPoint && pointAt
                ? `Off by default. Adds the coordinates and accuracy of the ${formatDateTime(pointAt)} point. Only include them if you're giving the file to someone you trust, such as the police.`
                : 'There is no recorded point to include.'
            }
            checked={includeLocation}
            disabled={!hasPoint}
            onChange={(e) => {
              setIncludeLocation(e.target.checked);
            }}
          />
          {exporter.isError ? (
            <PanelError error={exporter.error} title="Couldn't prepare the export." />
          ) : null}
        </DialogContent>
      </Dialog>
      {doc ? createPortal(<PrintableIncident doc={doc} />, document.body) : null}
    </Card>
  );
}

function PrintableIncident({ doc }: { doc: LostDeviceExportDto }): ReactNode {
  const i = doc.incident;
  return (
    <div className="print-root hidden p-8 font-sans text-black">
      <h1 className="text-2xl font-semibold">TraceGH lost-device incident</h1>
      <p>Generated {formatDateTime(doc.generatedAt)} (Africa/Accra)</p>
      <h2 className="mt-4 text-lg font-semibold">Device</h2>
      <p>
        {i.device.label}
        {i.device.platformLabel ? ` · ${i.device.platformLabel}` : ''}
        {i.device.revoked ? ' · revoked' : ''}
      </p>
      <p>
        Status: {i.status === 'OPEN' ? 'Open' : 'Resolved'} · opened {formatDateTime(i.createdAt)}
      </p>
      <h2 className="mt-4 text-lg font-semibold">Notes</h2>
      <p className="whitespace-pre-wrap">{i.notes ?? 'None'}</p>
      <h2 className="mt-4 text-lg font-semibold">Timeline</h2>
      <ul>
        {i.timeline.map((t, n) => (
          <li key={n}>
            {formatDateTime(t.at)}: {TIMELINE[t.type]}
            {t.note ? ` (“${t.note}”)` : ''}
          </li>
        ))}
      </ul>
      {doc.locationIncluded && doc.lastLocation ? (
        <>
          <h2 className="mt-4 text-lg font-semibold">Last recorded location</h2>
          <p>
            {doc.lastLocation.latitude.toFixed(5)}, {doc.lastLocation.longitude.toFixed(5)} (±
            {Math.round(doc.lastLocation.accuracyM)} m), recorded{' '}
            {formatDateTime(doc.lastLocation.capturedAt)}
          </p>
        </>
      ) : null}
      <p className="mt-6 text-sm">{doc.disclaimer}</p>
    </div>
  );
}
