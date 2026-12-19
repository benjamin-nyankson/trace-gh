'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PROPOSED_LOOKUP_RATE_LIMITS } from '@tracegh/constants';
import type { NumberLookupResultDto, PhoneNumberType } from '@tracegh/types';
import { parseGhanaNumber } from '@tracegh/validators';
import { Check, CircleHelp, Flag, Info, RotateCcw, Search, Timer, WifiOff, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SignalBadge } from '@/components/fraud/signal-badge';
import { GHANA_REGIONS, GHANA_VIEWBOX } from '@/components/landing/ghana-shape';
import { LookupHistoryCard } from '@/components/numbers/lookup-history-card';
import { PHONE_ERRORS, PhoneField, phoneErrorFromApi } from '@/components/numbers/phone-field';
import { PageHeader } from '@/components/shell/page-header';
import { RequestRef, errorMessage } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ApiRequestError, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { formatTime } from '@/lib/format';
import { useOnline } from '@/lib/use-online';
import { useUiStore } from '@/stores/ui-store';

const TYPE_LABEL: Record<PhoneNumberType, string> = {
  MOBILE: 'Mobile',
  FIXED_LINE: 'Fixed line',
  FIXED_LINE_OR_MOBILE: 'Fixed line or mobile',
  TOLL_FREE: 'Toll free',
  PREMIUM_RATE: 'Premium rate',
  SHARED_COST: 'Shared cost',
  VOIP: 'VoIP',
  PERSONAL_NUMBER: 'Personal number',
  PAGER: 'Pager',
  UAN: 'Universal access number',
  VOICEMAIL: 'Voicemail',
  UNKNOWN: 'Unknown',
};

/** Entrance delay for the staggered fade-up (CSS variable read by .lp-in). */
function delay(seconds: number): CSSProperties {
  return { '--d': `${String(seconds)}s` } as CSSProperties;
}

function clock(): number {
  return Date.now();
}

/** Approved screens 06 (Phone lookup) and 07 (Lookup result). */
export function LookupScreen(): ReactNode {
  const online = useOnline();
  const router = useRouter();
  const queryClient = useQueryClient();
  const setReportDraftNumber = useUiStore((s) => s.setReportDraftNumber);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const [value, setValue] = useState('');
  const [touched, setTouched] = useState(false);
  const [save, setSave] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [limitedUntil, setLimitedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [result, setResult] = useState<{ data: NumberLookupResultDto; at: string } | null>(null);

  const lookup = useMutation({
    mutationFn: (input: { number: string; saveToHistory: boolean }) =>
      apiData<NumberLookupResultDto>('/numbers/lookup', { method: 'POST', body: input }),
    onSuccess: (data) => {
      setResult({ data, at: new Date().toISOString() });
      void queryClient.invalidateQueries({ queryKey: keys.dashboard() });
      if (data.savedToHistory) void queryClient.invalidateQueries({ queryKey: keys.lookups() });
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
    if (result) resultRef.current?.focus();
  }, [result]);

  const limited = secondsLeft > 0;
  const submitting = lookup.isPending;
  const disabled = !online || limited || submitting;

  const submit = (): void => {
    setTouched(true);
    const parsed = parseGhanaNumber(value);
    if (!parsed.ok) {
      setInputError(PHONE_ERRORS[parsed.reason]);
      inputRef.current?.focus();
      return;
    }
    setInputError(null);
    lookup.mutate({ number: value.trim(), saveToHistory: save });
  };

  const another = (): void => {
    setResult(null);
    setValue('');
    setTouched(false);
    setInputError(null);
    lookup.reset();
    inputRef.current?.focus();
  };

  const otherError =
    lookup.isError &&
    !(
      lookup.error instanceof ApiRequestError &&
      (lookup.error.status === 429 || lookup.error.code === 'INVALID_PHONE_NUMBER')
    )
      ? lookup.error
      : null;

  return (
    <div className="relative isolate grid gap-4 overflow-x-clip">
      <div aria-hidden="true" className="lp-aurora opacity-50" />
      <PageHeader
        title="Phone Lookup"
        description="Check a Ghana number's format and original allocation. Never a location, owner or current carrier."
      />
      {!online ? (
        <Banner tone="warn" icon={WifiOff} title="You're offline">
          Lookups need a connection. Your saved history is hidden until you reconnect.
        </Banner>
      ) : null}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-3">
          <section
            aria-labelledby="lookup-h"
            className="lp-in lp-welcome relative overflow-hidden rounded-xl border px-4 pt-4 pb-5 md:px-5"
          >
            <svg
              aria-hidden="true"
              viewBox={GHANA_VIEWBOX}
              className="pointer-events-none absolute -top-8 -right-4 h-[160%] opacity-[0.1] max-sm:hidden"
              fill="none"
            >
              {GHANA_REGIONS.map((region) => (
                <path key={region.name} d={region.d} stroke="var(--primary-fg)" strokeWidth="1.5" />
              ))}
            </svg>
            <div className="relative mb-3">
              <p className="mb-1.5 inline-flex items-center gap-2 rounded-full border border-primary-fg/30 bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary-fg">
                <Search aria-hidden="true" className="size-3" />
                Format and original allocation
              </p>
              <h2 id="lookup-h" className="text-xl font-bold tracking-[-0.02em]">
                Look up a <span className="lp-gradient-text">Ghana number</span>
              </h2>
            </div>
            <form
              noValidate
              className="relative grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <PhoneField
                  ref={inputRef}
                  label="Phone number"
                  value={value}
                  touched={touched}
                  error={inputError}
                  disabled={!online}
                  hint="Local (024 123 4567) or +233 format."
                  onChange={(v) => {
                    setValue(v);
                    setTouched(true);
                    setInputError(null);
                  }}
                />
                <Button type="submit" variant="primary" className="sm:mt-6.5" disabled={disabled}>
                  {!online ? (
                    <WifiOff aria-hidden="true" />
                  ) : limited ? (
                    <Timer aria-hidden="true" />
                  ) : (
                    <Search aria-hidden="true" />
                  )}
                  {!online ? 'Reconnect to look up' : submitting ? 'Looking up…' : 'Look up'}
                </Button>
              </div>
              <Checkbox
                label="Save to my history"
                description="Off by default. Stores the masked number only, for 7 days."
                checked={save}
                onChange={(e) => {
                  setSave(e.target.checked);
                }}
              />
              {limited ? (
                <Banner
                  tone="error"
                  title={`Lookup limit reached. Try again in ${String(secondsLeft)} seconds.`}
                >
                  {PROPOSED_LOOKUP_RATE_LIMITS.perMinute} lookups per minute,{' '}
                  {PROPOSED_LOOKUP_RATE_LIMITS.perDay} per day per account (proposed). Error 429
                  {lookup.error ? <RequestRef error={lookup.error} /> : null}
                </Banner>
              ) : null}
              {otherError ? (
                <Banner tone="error" title="The lookup didn't finish.">
                  {errorMessage(otherError)} <RequestRef error={otherError} />
                </Banner>
              ) : null}
            </form>
          </section>
          {result ? (
            <ResultCard
              key={result.at}
              result={result.data}
              at={result.at}
              headingRef={resultRef}
              onAnother={another}
              onReport={() => {
                setReportDraftNumber(result.data.nationalFormat);
                router.push('/reports/new');
              }}
            />
          ) : null}
        </div>
        <div className="grid gap-3">
          <Card className="lp-panel lp-in" style={delay(0.1)}>
            <CardHeader title="What a lookup can tell you" />
            <ul className="grid gap-2 text-sm">
              <Can yes>Whether the format is possible and valid</Can>
              <Can yes>Who the range was originally assigned to (NCA, Nov 2021)</Can>
              <Can yes>Whether moderated community reports exist</Can>
              <Can>The current carrier: numbers can be ported</Can>
              <Can>Who uses the number</Can>
              <Can>Where the phone is</Can>
            </ul>
          </Card>
          <Card className="lp-panel lp-in" style={delay(0.18)}>
            <CardHeader title="Lookup allowance" description="Proposed limits per account" />
            <p className="text-sm">
              <b>{PROPOSED_LOOKUP_RATE_LIMITS.perMinute}</b> lookups per minute and{' '}
              <b>{PROPOSED_LOOKUP_RATE_LIMITS.perDay}</b> per day. Malformed attempts count too, so
              nobody can work through number ranges.
            </p>
          </Card>
          <div className="lp-in" style={delay(0.26)}>
            <LookupHistoryCard />
          </div>
        </div>
      </div>
    </div>
  );
}

function Can({ yes = false, children }: { yes?: boolean; children: ReactNode }): ReactNode {
  return (
    <li className="flex items-start gap-2">
      {yes ? (
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/25 text-primary-fg ring-1 ring-primary-fg/30">
          <Check aria-hidden="true" className="size-3" />
        </span>
      ) : (
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-inset text-muted ring-1 ring-border">
          <X aria-hidden="true" className="size-3" />
        </span>
      )}
      <span>
        <span className="sr-only">{yes ? 'Shown: ' : 'Never shown: '}</span>
        {children}
      </span>
    </li>
  );
}

function ResultCard({
  result: r,
  at,
  headingRef,
  onAnother,
  onReport,
}: {
  result: NumberLookupResultDto;
  at: string;
  headingRef: React.Ref<HTMLHeadingElement>;
  onAnother: () => void;
  onReport: () => void;
}): ReactNode {
  const yesNo = (v: boolean): string => (v ? 'Yes' : 'No');
  return (
    <Card aria-live="polite" className="lp-panel lp-in">
      <p className="text-xs font-semibold tracking-[0.06em] text-primary-fg uppercase">
        Lookup result · {formatTime(at)}
      </p>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="mt-1 text-[28px] leading-9 font-extrabold tracking-[-0.02em] tabular-nums outline-none"
      >
        {r.nationalFormat}
      </h2>
      <p className="text-sm text-muted">
        {r.savedToHistory ? `Saved to history as ${r.maskedNumber}` : 'Not saved to your history'}
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Inset>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-muted">Normalized</dt>
            <dd className="text-right font-semibold tabular-nums">{r.normalized}</dd>
            <dt className="text-muted">National format</dt>
            <dd className="text-right font-semibold tabular-nums">{r.nationalFormat}</dd>
            <dt className="text-muted">Possible format</dt>
            <dd className="text-right font-semibold">{yesNo(r.possibleFormat)}</dd>
            <dt className="text-muted">Valid format</dt>
            <dd className="text-right font-semibold">{yesNo(r.validFormat)}</dd>
            <dt className="text-muted">Number type</dt>
            <dd className="text-right font-semibold">{TYPE_LABEL[r.numberType]}</dd>
          </dl>
        </Inset>
        <Inset>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold">Original allocation</h3>
            <Badge tone={r.allocationStatus === 'FOUND' ? 'ok' : 'neutral'}>
              {r.allocationStatus === 'FOUND' ? 'Found' : 'Unknown'}
            </Badge>
          </div>
          {r.originalProvider ? (
            <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-muted">Assigned to</dt>
              <dd className="text-right font-semibold">{r.originalProvider.providerName}</dd>
              <dt className="text-muted">Prefix</dt>
              <dd className="text-right font-semibold tabular-nums">{r.originalProvider.prefix}</dd>
              <dt className="text-muted">Dataset</dt>
              <dd className="text-right font-semibold">{r.originalProvider.datasetVersion}</dd>
              <dt className="text-muted">Source</dt>
              <dd className="text-right">
                <a
                  href={r.originalProvider.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-accent-fg underline-offset-2 hover:underline"
                >
                  NCA Numbering Plan for Ghana
                </a>
              </dd>
            </dl>
          ) : (
            <p className="mt-2 text-sm text-muted">
              No assignee in the cited source{r.datasetVersion ? ` (${r.datasetVersion})` : ''}.
            </p>
          )}
        </Inset>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Inset>
          <div className="flex items-center gap-1.5">
            <h3 className="font-semibold">Current carrier</h3>
            <CircleHelp aria-hidden="true" className="size-4 text-muted" />
          </div>
          <p className="mt-1 font-semibold">Not available</p>
          <p className="text-sm text-muted">
            Numbers can be ported. The current carrier is never inferred from the digits.
          </p>
        </Inset>
        <Inset>
          <h3 className="font-semibold">Report signal</h3>
          <div className="mt-1.5">
            <SignalBadge label={r.reportSummary.label} />
          </div>
          <p className="mt-1.5 text-sm text-muted">
            {r.reportSummary.label === 'UNAVAILABLE'
              ? 'Report signal is not available right now.'
              : r.reportSummary.disputeUnderReview
                ? 'Someone who says they use this number asked moderators to look again.'
                : 'Moderated community reports only. They are allegations, not proof.'}
          </p>
        </Inset>
      </div>
      <ul className="mt-3 grid gap-1.5 text-sm text-muted">
        {r.disclaimers.map((d) => (
          <li key={d} className="flex items-start gap-2">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {d}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={onAnother}>
          <RotateCcw aria-hidden="true" /> Look up another
        </Button>
        <Button onClick={onReport}>
          <Flag aria-hidden="true" /> Report this number
        </Button>
      </div>
    </Card>
  );
}
