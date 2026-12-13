'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PROPOSED_LOOKUP_RATE_LIMITS, type CategoryShare } from '@tracegh/constants';
import type { ScamCheckResultDto } from '@tracegh/types';
import { parseGhanaNumber } from '@tracegh/validators';
import {
  Flag,
  Info,
  PhoneCall,
  Search,
  ShieldAlert,
  ShieldQuestion,
  Timer,
  TriangleAlert,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DisputeDialog } from '@/components/fraud/dispute-dialog';
import { SIGNAL_STYLE, SignalBadge } from '@/components/fraud/signal-badge';
import { LookupHistoryCard } from '@/components/numbers/lookup-history-card';
import { PHONE_ERRORS, PhoneField, phoneErrorFromApi } from '@/components/numbers/phone-field';
import { PageHeader } from '@/components/shell/page-header';
import { RequestRef, errorMessage } from '@/components/states/error-state';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ApiRequestError, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { useProfile } from '@/lib/auth/signed-in';
import { categoryLabel, formatMonth } from '@/lib/format';
import { useOnline } from '@/lib/use-online';
import { useUiStore } from '@/stores/ui-store';

const SHARE_LABEL: Record<CategoryShare, string> = { MOST: 'Most', SOME: 'Some', FEW: 'Few' };
const SHARE_WIDTH: Record<CategoryShare, string> = { MOST: 'w-full', SOME: 'w-1/2', FEW: 'w-1/5' };

function clock(): number {
  return Date.now();
}

/** Approved screen 14. */
export function ScamCheckerScreen(): ReactNode {
  const online = useOnline();
  const router = useRouter();
  const profile = useProfile();
  const queryClient = useQueryClient();
  const setReportDraftNumber = useUiStore((s) => s.setReportDraftNumber);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const [value, setValue] = useState('');
  const [touched, setTouched] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [limitedUntil, setLimitedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [checked, setChecked] = useState<{ number: string; result: ScamCheckResultDto } | null>(
    null,
  );
  const [disputing, setDisputing] = useState(false);
  const saving = profile.preferences.saveLookupsByDefault;

  const check = useMutation({
    mutationFn: (number: string) =>
      apiData<ScamCheckResultDto>('/reports/check', {
        method: 'POST',
        body: { number, saveToHistory: saving },
      }),
    onSuccess: (result, number) => {
      setChecked({ number, result });
      void queryClient.invalidateQueries({ queryKey: keys.dashboard() });
      if (result.savedToHistory) void queryClient.invalidateQueries({ queryKey: keys.lookups() });
    },
    onError: (error) => {
      if (error instanceof ApiRequestError && error.status === 429) {
        const at = clock();
        setNow(at);
        setLimitedUntil(at + (error.retryAfter ?? 60) * 1000);
      } else if (error instanceof ApiRequestError && error.code === 'INVALID_PHONE_NUMBER') {
        setInputError(phoneErrorFromApi(error.details) ?? error.message);
        inputRef.current?.focus();
      }
    },
  });

  const secondsLeft =
    limitedUntil === null ? 0 : Math.max(0, Math.ceil((limitedUntil - now) / 1000));
  useEffect(() => {
    if (limitedUntil === null) return undefined;
    const id = setInterval(() => {
      const t = clock();
      setNow(t);
      if (t >= limitedUntil) setLimitedUntil(null);
    }, 1000);
    return () => {
      clearInterval(id);
    };
  }, [limitedUntil]);
  useEffect(() => {
    if (checked) resultRef.current?.focus();
  }, [checked]);

  const limited = secondsLeft > 0;
  const submit = (): void => {
    setTouched(true);
    const parsed = parseGhanaNumber(value);
    if (!parsed.ok) {
      setInputError(PHONE_ERRORS[parsed.reason]);
      inputRef.current?.focus();
      return;
    }
    setInputError(null);
    check.mutate(value.trim());
  };
  const otherError =
    check.isError &&
    !(
      check.error instanceof ApiRequestError &&
      (check.error.status === 429 || check.error.code === 'INVALID_PHONE_NUMBER')
    )
      ? check.error
      : null;
  const wait = `${String(Math.floor(secondsLeft / 60))}:${String(secondsLeft % 60).padStart(2, '0')}`;

  return (
    <div className="grid gap-4">
      <PageHeader
        title="Scam checker"
        description="See whether other TraceGH users have reported a number, after a moderator reviewed the report. Reports are allegations, not proof."
      />
      {!online ? (
        <Banner tone="warn" icon={WifiOff} title="You're offline">
          Checks need a connection.
        </Banner>
      ) : null}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-3">
          <Card>
            <CardHeader
              title="Check a number"
              description={
                saving
                  ? 'Ghana numbers only. Checks are saved to your history, masked, for 7 days.'
                  : 'Ghana numbers only. Checks are not saved unless you turn on lookup history.'
              }
            />
            <form
              noValidate
              className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <PhoneField
                ref={inputRef}
                label="Phone number"
                value={value}
                touched={touched}
                error={inputError}
                disabled={!online}
                hint="Enter a 10-digit Ghana number, like 055 012 3456."
                onChange={(v) => {
                  setValue(v);
                  setTouched(true);
                  setInputError(null);
                }}
              />
              <Button
                type="submit"
                variant="primary"
                className="sm:mt-6.5"
                disabled={!online || limited || check.isPending}
              >
                {limited ? <Timer aria-hidden="true" /> : <Search aria-hidden="true" />}
                {limited ? `Wait ${wait}` : check.isPending ? 'Checking…' : 'Check'}
              </Button>
            </form>
            {limited ? (
              <Banner tone="warn" className="mt-3" title="You've reached the check limit for now.">
                You can check {PROPOSED_LOOKUP_RATE_LIMITS.perMinute} numbers a minute and{' '}
                {PROPOSED_LOOKUP_RATE_LIMITS.perDay} a day, shared with Phone Lookup. Try again in{' '}
                {secondsLeft} seconds. Limits stop anyone from checking numbers in bulk.
                {check.error ? <RequestRef error={check.error} /> : null}
              </Banner>
            ) : null}
            {otherError ? (
              <Banner tone="error" className="mt-3" title="The check didn't finish.">
                {errorMessage(otherError)} <RequestRef error={otherError} />
              </Banner>
            ) : null}
          </Card>
          {checked ? (
            <ResultCard
              result={checked.result}
              headingRef={resultRef}
              onReport={() => {
                setReportDraftNumber(checked.result.nationalFormat);
                router.push('/reports/new');
              }}
              onDispute={() => {
                setDisputing(true);
              }}
              onLookup={() => {
                router.push('/lookup');
              }}
            />
          ) : (
            <Card>
              <EmptyState icon={ShieldQuestion} title="Enter a number to check it">
                You&apos;ll see whether moderators approved any reports about it, and which kinds of
                scam they describe. You won&apos;t see who reported it or what they wrote.
              </EmptyState>
            </Card>
          )}
        </div>
        <div className="grid gap-3">
          <Card>
            <CardHeader title="What the labels mean" />
            <ul className="grid gap-2.5 text-sm">
              <li className="grid gap-1">
                <SignalBadge label="NO_REPORTS" />
                <span className="text-muted">
                  No approved reports. Pending or rejected reports are never counted.
                </span>
              </li>
              <li className="grid gap-1">
                <SignalBadge label="LIMITED_REPORTS" />
                <span className="text-muted">1 or 2 approved reports.</span>
              </li>
              <li className="grid gap-1">
                <SignalBadge label="MULTIPLE_MODERATED_REPORTS" />
                <span className="text-muted">3 or more approved reports.</span>
              </li>
            </ul>
            <p className="mt-3 text-sm text-muted">
              Labels never say &ldquo;scammer&rdquo; or &ldquo;dangerous&rdquo;. Reports older than
              12 months stop counting.
            </p>
          </Card>
          <Card>
            <CardHeader title="Before you pay or share anything" />
            <ul className="grid gap-3 text-sm">
              <Tip icon={ShieldAlert} title="Never share your PIN or codes">
                No real company or network asks for your mobile money PIN or a one-time code by
                phone or SMS.
              </Tip>
              <Tip icon={PhoneCall} title="Call back on an official number">
                If someone says they&apos;re from your bank or network, hang up and call the number
                printed on your card or their official website.
              </Tip>
              <Tip icon={Zap} title="Pressure is a warning sign">
                &ldquo;Act now&rdquo;, &ldquo;you&apos;ve won&rdquo; and &ldquo;your account will be
                blocked&rdquo; are common scam lines.
              </Tip>
            </ul>
          </Card>
          {saving ? <LookupHistoryCard /> : null}
        </div>
      </div>
      {checked ? (
        <DisputeDialog
          open={disputing}
          onOpenChange={setDisputing}
          number={checked.number}
          nationalFormat={checked.result.nationalFormat}
        />
      ) : null}
    </div>
  );
}

function Tip({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Flag;
  title: string;
  children: ReactNode;
}): ReactNode {
  return (
    <li className="flex gap-2.5">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-fg" />
      <span>
        <b className="block font-semibold">{title}</b>
        <span className="text-muted">{children}</span>
      </span>
    </li>
  );
}

function ResultCard({
  result: r,
  headingRef,
  onReport,
  onDispute,
  onLookup,
}: {
  result: ScamCheckResultDto;
  headingRef: React.Ref<HTMLHeadingElement>;
  onReport: () => void;
  onDispute: () => void;
  onLookup: () => void;
}): ReactNode {
  const counts: Record<typeof r.label, { value: string; note: string }> = {
    MULTIPLE_MODERATED_REPORTS: { value: '3 or more', note: 'Exact count not shown' },
    LIMITED_REPORTS: { value: '1 or 2', note: "Pending reports aren't counted" },
    NO_REPORTS: { value: 'None', note: "Pending reports aren't counted" },
    UNAVAILABLE: { value: 'Not available', note: 'Report signal is not available right now' },
  };
  const hasReports = r.label === 'LIMITED_REPORTS' || r.label === 'MULTIPLE_MODERATED_REPORTS';
  const Icon = SIGNAL_STYLE[r.label].icon;
  return (
    <Card aria-live="polite">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-[0.06em] text-muted uppercase">Result for</p>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="text-2xl font-semibold tabular-nums outline-none"
          >
            {r.nationalFormat}
          </h2>
        </div>
        <span
          className="flex items-center gap-2 text-lg font-semibold"
          style={{ color: SIGNAL_STYLE[r.label].color }}
        >
          <Icon aria-hidden="true" className="size-5" />
          <span className="text-text">
            <SignalBadge label={r.label} />
          </span>
        </span>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Inset>
          <p className="text-sm text-muted">Approved reports</p>
          <p className="font-semibold">{counts[r.label].value}</p>
          <p className="text-xs text-muted">{counts[r.label].note}</p>
        </Inset>
        <Inset>
          <p className="text-sm text-muted">Most recent approved</p>
          <p className="font-semibold">
            {r.mostRecentApprovedMonth ? formatMonth(r.mostRecentApprovedMonth) : '—'}
          </p>
          <p className="text-xs text-muted">
            {r.mostRecentApprovedMonth ? 'Month only' : 'Nothing approved'}
          </p>
        </Inset>
        <Inset>
          <p className="text-sm text-muted">Disputes</p>
          <p className="font-semibold">
            {r.disputeUnderReview ? '1 under review' : hasReports ? 'None open' : '—'}
          </p>
          <p className="text-xs text-muted">
            {r.disputeUnderReview
              ? 'Result may change'
              : hasReports
                ? "The number's user can dispute"
                : 'Nothing to dispute'}
          </p>
        </Inset>
      </div>
      {r.categories.length > 0 ? (
        <section className="mt-4">
          <h3 className="font-semibold">What the approved reports describe</h3>
          <ul className="mt-2 grid gap-2">
            {r.categories.map((c) => (
              <li
                key={c.category}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[180px_minmax(0,1fr)_auto]"
              >
                <span>{categoryLabel(c.category)}</span>
                {c.share ? (
                  <>
                    <span
                      className="col-span-2 row-start-2 h-2 overflow-hidden rounded-full bg-inset sm:col-span-1 sm:row-start-auto"
                      aria-hidden="true"
                    >
                      <span
                        className={`block h-full rounded-full bg-warning ${SHARE_WIDTH[c.share]}`}
                      />
                    </span>
                    <b className="col-start-2 row-start-1 sm:col-start-auto sm:row-start-auto">
                      {SHARE_LABEL[c.share]}
                    </b>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">
            {r.categories.some((c) => c.share)
              ? 'Shown as most, some or few, never exact numbers, so no single report can be picked out.'
              : 'With only one or two reports, we show the category without proportions.'}
          </p>
        </section>
      ) : null}
      {r.label === 'NO_REPORTS' ? (
        <Banner tone="info" className="mt-4" title="No reports doesn't mean safe.">
          New scam numbers appear all the time, and most scams are never reported. Stay careful with
          anyone asking for money, codes or your PIN.
        </Banner>
      ) : null}
      {r.disputeUnderReview ? (
        <Banner
          tone="warn"
          icon={TriangleAlert}
          className="mt-4"
          title="A dispute is under review."
        >
          Someone who says they use this number asked moderators to look again. The result may
          change.
        </Banner>
      ) : null}
      <ul className="mt-4 grid gap-1.5 text-sm text-muted">
        {r.disclaimers.map((d) => (
          <li key={d} className="flex items-start gap-2">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {d}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={onReport}>
          <Flag aria-hidden="true" /> Report this number
        </Button>
        {hasReports ? <Button onClick={onDispute}>This is my number: dispute</Button> : null}
        <Button variant="ghost" onClick={onLookup}>
          <Search aria-hidden="true" /> Look up allocation
        </Button>
      </div>
    </Card>
  );
}
