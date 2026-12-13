'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  GHANA_REGIONS,
  REPORT_LIMITS,
  type GhanaRegionCode,
  type ReportCategory,
} from '@tracegh/constants';
import type { FraudReportDto } from '@tracegh/types';
import { parseGhanaNumber } from '@tracegh/validators';
import { CircleCheck, MailWarning } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CategoryPicker } from '@/components/fraud/category-picker';
import { PHONE_ERRORS, PhoneField, phoneErrorFromApi } from '@/components/numbers/phone-field';
import { PageHeader } from '@/components/shell/page-header';
import { RequestRef, errorMessage } from '@/components/states/error-state';
import { Banner } from '@/components/ui/banner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ApiRequestError, apiData } from '@/lib/api/client';
import { detailString } from '@/lib/api/details';
import { keys } from '@/lib/api/keys';
import { useProfile } from '@/lib/auth/signed-in';
import { categoryLabel, formatDate, TIME_ZONE } from '@/lib/format';
import { useUiStore } from '@/stores/ui-store';

interface Draft {
  number: string;
  category: ReportCategory | null;
  description: string;
  incidentDate: string;
  regionCode: GhanaRegionCode | '';
}

const EMPTY: Draft = {
  number: '',
  category: null,
  description: '',
  incidentDate: '',
  regionCode: '',
};

function today(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
}

function validate(d: Draft): Partial<Record<'number' | 'category' | 'description', string>> {
  const errors: Partial<Record<'number' | 'category' | 'description', string>> = {};
  const parsed = parseGhanaNumber(d.number);
  if (!parsed.ok) errors.number = PHONE_ERRORS[parsed.reason];
  if (!d.category) errors.category = 'Choose a category.';
  const len = d.description.trim().length;
  if (len < REPORT_LIMITS.descriptionMinLength)
    errors.description = `Add a little more detail: at least ${String(REPORT_LIMITS.descriptionMinLength)} characters (${String(len)} / ${String(REPORT_LIMITS.descriptionMaxLength)}).`;
  return errors;
}

/** Approved screen 15. */
export function SubmitReportScreen(): ReactNode {
  const profile = useProfile();
  const queryClient = useQueryClient();
  const takeDraft = useUiStore((s) => s.reportDraftNumber);
  const setReportDraftNumber = useUiStore((s) => s.setReportDraftNumber);
  const [draft, setDraft] = useState<Draft>(() => ({ ...EMPTY, number: takeDraft ?? '' }));
  const [step, setStep] = useState<'details' | 'review'>('details');
  const [tried, setTried] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [confirmTried, setConfirmTried] = useState(false);
  const [numberError, setNumberError] = useState<string | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (takeDraft !== null) setReportDraftNumber(null);
  }, [takeDraft, setReportDraftNumber]);

  const submit = useMutation({
    mutationFn: () =>
      apiData<FraudReportDto>('/reports', {
        method: 'POST',
        body: {
          number: draft.number.trim(),
          category: draft.category,
          description: draft.description.trim(),
          ...(draft.incidentDate
            ? { incidentAt: new Date(`${draft.incidentDate}T12:00:00Z`).toISOString() }
            : {}),
          ...(draft.regionCode ? { regionCode: draft.regionCode } : {}),
          confirm: true,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['private', 'reports'] });
      void queryClient.invalidateQueries({ queryKey: keys.dashboard() });
    },
    onError: (error) => {
      if (error instanceof ApiRequestError && error.code === 'INVALID_PHONE_NUMBER') {
        setNumberError(phoneErrorFromApi(error.details) ?? error.message);
        setStep('details');
      }
    },
  });

  useEffect(() => {
    headingRef.current?.focus();
  }, [step, submit.isSuccess]);

  const errors = tried ? validate(draft) : {};
  const errorCount = Object.keys(errors).length;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]): void => {
    setDraft((d) => ({ ...d, [key]: value }));
  };
  const parsedNumber = parseGhanaNumber(draft.number);
  const numberText = parsedNumber.ok ? parsedNumber.number.nationalFormat : draft.number;
  const region = GHANA_REGIONS.find((r) => r.code === draft.regionCode);
  const duplicate =
    submit.error instanceof ApiRequestError &&
    detailString(submit.error.details, 'reason') === 'PENDING_REPORT_EXISTS'
      ? submit.error
      : null;

  if (!profile.verifiedAt) {
    return (
      <div className="grid gap-4">
        <PageHeader
          title="Report a number"
          description="Tell us about a scam call or message. A moderator reviews every report before it counts."
        />
        <Card className="max-w-xl">
          <div className="flex items-start gap-3">
            <MailWarning aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
            <div>
              <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
                Verify your email to report
              </h2>
              <p className="mt-1 text-muted">
                Reporting needs a verified email. This helps stop fake and bulk reports. Google
                accounts are already verified.
              </p>
              <p className="mt-2 text-sm text-muted">
                Verification emails aren&apos;t available in this demo yet, so sign in with Google
                to report.
              </p>
              <Link href="/fraud" className={buttonVariants({ className: 'mt-4' })}>
                Back to Scam checker
              </Link>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (submit.isSuccess) {
    return (
      <div className="grid gap-4">
        <PageHeader
          title="Report a number"
          description="Tell us about a scam call or message. A moderator reviews every report before it counts."
        />
        <Card className="max-w-2xl">
          <div className="flex items-start gap-3">
            <CircleCheck aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-primary-fg" />
            <div>
              <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
                Submitted for moderation
              </h2>
              <p className="mt-1 text-muted">
                Your report is{' '}
                <b className="text-text">not published until a moderator reviews it</b>. If
                it&apos;s approved, it counts toward this number&apos;s signal without showing your
                name or what you wrote.
              </p>
              <p className="mt-2 text-sm">
                Reference <b className="tabular-nums">{submit.data.reference}</b> · You&apos;ll get
                a notification when it&apos;s reviewed.
              </p>
              {submit.data.redactedNumberCount > 0 ? (
                <p className="mt-1 text-sm text-muted">
                  We removed{' '}
                  {submit.data.redactedNumberCount === 1
                    ? 'a phone number'
                    : `${String(submit.data.redactedNumberCount)} phone numbers`}{' '}
                  from what you wrote.
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={`/reports?open=${encodeURIComponent(submit.data.id)}`}
                  className={buttonVariants({ variant: 'primary' })}
                >
                  View my reports
                </Link>
                <Button
                  onClick={() => {
                    setDraft(EMPTY);
                    setStep('details');
                    setTried(false);
                    setConfirm(false);
                    setConfirmTried(false);
                    submit.reset();
                  }}
                >
                  Report another number
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <PageHeader
        title="Report a number"
        description="Tell us about a scam call or message. A moderator reviews every report before it counts. Nothing is published until then."
      />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <ol className="mb-4 flex flex-wrap gap-4 text-sm" aria-label="Steps">
            {(['details', 'review'] as const).map((s, i) => (
              <li
                key={s}
                aria-current={step === s ? 'step' : undefined}
                className={
                  step === s
                    ? 'flex items-center gap-2 font-semibold'
                    : 'flex items-center gap-2 text-muted'
                }
              >
                <span
                  className={
                    step === s
                      ? 'grid size-6 place-items-center rounded-full bg-primary text-white'
                      : 'grid size-6 place-items-center rounded-full border border-border'
                  }
                >
                  {i + 1}
                </span>
                {s === 'details' ? 'Details' : 'Review and submit'}
              </li>
            ))}
          </ol>
          {step === 'details' ? (
            <form
              noValidate
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                setTried(true);
                setNumberError(null);
                if (Object.keys(validate(draft)).length > 0) {
                  summaryRef.current?.focus();
                  return;
                }
                setStep('review');
              }}
            >
              <h2 ref={headingRef} tabIndex={-1} className="sr-only">
                Details
              </h2>
              {errorCount > 0 ? (
                <div ref={summaryRef} tabIndex={-1} className="outline-none">
                  <Banner
                    tone="error"
                    title={`Check ${String(errorCount)} field${errorCount === 1 ? '' : 's'}.`}
                  >
                    Fix the highlighted fields to continue.
                  </Banner>
                </div>
              ) : null}
              <PhoneField
                label="Number you're reporting"
                value={draft.number}
                touched={tried || draft.number.length > 0}
                error={numberError ?? errors.number ?? null}
                hint="Enter a 10-digit Ghana number."
                onChange={(v) => {
                  set('number', v);
                  setNumberError(null);
                }}
              />
              <CategoryPicker
                value={draft.category}
                onChange={(v) => {
                  set('category', v);
                }}
                error={errors.category}
              />
              <Field
                label="What happened?"
                hint={`Don't include other people's personal data: no names, other phone numbers, account numbers, addresses or photos. ${String(draft.description.trim().length)} / ${String(REPORT_LIMITS.descriptionMaxLength)}`}
                error={errors.description}
              >
                <Textarea
                  rows={5}
                  maxLength={REPORT_LIMITS.descriptionMaxLength}
                  value={draft.description}
                  placeholder="Describe what the caller or sender did."
                  onChange={(e) => {
                    set('description', e.target.value);
                  }}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="When did it happen?" optional>
                  <Input
                    type="date"
                    max={today()}
                    value={draft.incidentDate}
                    onChange={(e) => {
                      set('incidentDate', e.target.value);
                    }}
                  />
                </Field>
                <Field
                  label="Your region"
                  hint="Only used in region totals of 10 or more reports. Never your exact location."
                >
                  <Select
                    value={draft.regionCode}
                    onChange={(e) => {
                      set('regionCode', e.target.value as GhanaRegionCode | '');
                    }}
                  >
                    <option value="">Prefer not to say</option>
                    {[...GHANA_REGIONS]
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.name}
                        </option>
                      ))}
                  </Select>
                </Field>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="primary">
                  Continue to review
                </Button>
                <Link href="/fraud" className={buttonVariants()}>
                  Cancel
                </Link>
              </div>
            </form>
          ) : (
            <div className="grid gap-4">
              <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
                Check your report
              </h2>
              <Inset>
                <dl className="grid gap-2 text-sm sm:grid-cols-[140px_minmax(0,1fr)]">
                  <dt className="text-muted">Number</dt>
                  <dd className="font-semibold tabular-nums">{numberText}</dd>
                  <dt className="text-muted">Category</dt>
                  <dd className="font-semibold">
                    {draft.category ? categoryLabel(draft.category) : '—'}
                  </dd>
                  <dt className="text-muted">What happened</dt>
                  <dd className="whitespace-pre-wrap">{draft.description.trim()}</dd>
                  <dt className="text-muted">When</dt>
                  <dd>
                    {draft.incidentDate
                      ? formatDate(`${draft.incidentDate}T12:00:00Z`, true)
                      : 'Not given'}
                  </dd>
                  <dt className="text-muted">Region</dt>
                  <dd>{region?.name ?? 'Prefer not to say'}</dd>
                </dl>
              </Inset>
              <Checkbox
                label="This is true to the best of my knowledge, and it doesn't include anyone else's personal data. I understand false reports can be rejected and my account limited."
                checked={confirm}
                aria-invalid={confirmTried && !confirm ? true : undefined}
                onChange={(e) => {
                  setConfirm(e.target.checked);
                }}
              />
              {confirmTried && !confirm ? (
                <Banner tone="error">Tick the box to confirm before submitting.</Banner>
              ) : null}
              {duplicate ? (
                <Banner tone="warn" title="You already reported this number.">
                  That report is still waiting for review. You can add details to it instead of
                  sending a second one.{' '}
                  <Link
                    className="font-semibold text-accent-fg underline"
                    href={`/reports?open=${encodeURIComponent(detailString(duplicate.details, 'reportId') ?? '')}`}
                  >
                    Open my report
                  </Link>
                </Banner>
              ) : submit.isError &&
                !(
                  submit.error instanceof ApiRequestError &&
                  submit.error.code === 'INVALID_PHONE_NUMBER'
                ) ? (
                <Banner tone="error" title="Your report wasn't sent.">
                  {errorMessage(submit.error)} <RequestRef error={submit.error} />
                </Banner>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  disabled={submit.isPending}
                  onClick={() => {
                    setConfirmTried(true);
                    if (confirm) submit.mutate();
                  }}
                >
                  {submit.isPending ? 'Submitting…' : 'Submit for moderation'}
                </Button>
                <Button
                  onClick={() => {
                    setStep('details');
                    submit.reset();
                  }}
                >
                  Edit
                </Button>
              </div>
            </div>
          )}
        </Card>
        <div className="grid gap-3">
          <Card>
            <CardHeader title="What happens next" />
            <ol className="grid gap-2 text-sm">
              <li>
                <b>Pending.</b>{' '}
                <span className="text-muted">Only you and moderators can see your report.</span>
              </li>
              <li>
                <b>Reviewed.</b>{' '}
                <span className="text-muted">
                  A moderator approves or rejects it and records a reason.
                </span>
              </li>
              <li>
                <b>If approved,</b>{' '}
                <span className="text-muted">
                  it adds to the number&apos;s label. The text and your name are never shown.
                </span>
              </li>
              <li>
                <b>You stay in control.</b>{' '}
                <span className="text-muted">Withdraw it any time in My reports.</span>
              </li>
            </ol>
          </Card>
          <Card>
            <CardHeader title="A good report" />
            <ul className="grid gap-2 text-sm">
              <li>
                <b className="block">Say what they did</b>
                <span className="text-muted">
                  What they asked for, how they contacted you, what they claimed to be.
                </span>
              </li>
              <li>
                <b className="block">Leave others out</b>
                <span className="text-muted">
                  Don&apos;t name anyone, or include other numbers, account details or screenshots.
                </span>
              </li>
              <li>
                <b className="block">Reports are allegations</b>
                <span className="text-muted">
                  They help warn others but aren&apos;t proof. If you lost money, also report to the
                  police and your network.
                </span>
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
