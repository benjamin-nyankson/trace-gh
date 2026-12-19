import {
  ArrowRight,
  Ban,
  CircleCheck,
  Clock,
  Database,
  EyeOff,
  Flag,
  Info,
  MapPinOff,
  Radio,
  Search,
  ShieldCheck,
  Square,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { GHANA_REGIONS, GHANA_VIEWBOX } from '@/components/landing/ghana-shape';
import { HeroScene } from '@/components/landing/hero-scene';
import { OAuthReturn } from '@/components/landing/oauth-return';
import { TiltCard } from '@/components/landing/tilt-card';
import { Brand } from '@/components/shell/brand';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, Inset } from '@/components/ui/card';

export const metadata: Metadata = { title: { absolute: 'TraceGH · Phone safety for Ghana' } };

function Row({ label, children }: { label: string; children: ReactNode }): ReactNode {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted">{label}</span>
      <span className="font-medium">{children}</span>
    </div>
  );
}

function SectionHeading({
  id,
  eyebrow,
  title,
  text,
}: {
  id: string;
  eyebrow: string;
  title: string;
  text?: string;
}): ReactNode {
  return (
    <div className="lp-reveal mx-auto mb-7 max-w-[60ch] text-center">
      <p className="mb-2 text-xs font-semibold tracking-[0.08em] text-primary-fg uppercase">
        {eyebrow}
      </p>
      <h2
        id={id}
        className="mb-2 text-2xl font-bold tracking-[-0.02em] text-balance md:text-[28px] md:leading-9"
      >
        {title}
      </h2>
      {text ? <p className="text-md text-pretty text-muted">{text}</p> : null}
    </div>
  );
}

const NAV = [
  ['#features', 'Features'],
  ['#how', 'How sharing works'],
  ['#privacy', 'Privacy'],
  ['#limits', "What it can't do"],
] as const;

const TRUST = [
  { icon: UserCheck, text: 'Consent first' },
  { icon: EyeOff, text: 'History off by default' },
  { icon: Database, text: 'Export or delete anytime' },
] as const;

const STEPS = [
  {
    icon: Users,
    title: 'Pick one person',
    text: 'Name the one person who may see your device, and choose 15 minutes, 1, 4 or 8 hours.',
  },
  {
    icon: UserCheck,
    title: 'They accept',
    text: 'Nothing is shared until they accept your invitation. They see only what you send.',
  },
  {
    icon: Clock,
    title: 'Stop anytime',
    text: 'One tap ends it for both of you. If you forget, it ends on its own when time runs out.',
  },
] as const;

const PRIVACY = [
  {
    icon: EyeOff,
    title: 'History is off by default',
    text: 'Saved lookups are masked and deleted after 7 days.',
  },
  {
    icon: MapPinOff,
    title: 'No location from numbers',
    text: 'Digits never reveal a place, and we never guess one.',
  },
  {
    icon: UserX,
    title: "Admins can't see you",
    text: 'Moderators see redacted reports, never your location.',
  },
  {
    icon: Database,
    title: 'Your data, your call',
    text: 'Export everything or delete your account in Settings.',
  },
] as const;

const DOES = [
  <>
    Checks the format of a Ghana number and shows the operator its range was{' '}
    <strong>originally assigned</strong> to, from a dated NCA source
  </>,
  <>
    Shows how many <strong>moderated</strong> community reports a number has
  </>,
  <>
    Shares <strong>your own device&apos;s</strong> location with one named person, with your
    consent, until you stop or time runs out
  </>,
];

const NEVER = [
  'Find where a phone number or its owner is',
  'Reveal who owns a number, or its current carrier',
  'Track anyone without their knowledge',
];

function FeatureIcon({ children }: { children: ReactNode }): ReactNode {
  return (
    <span className="grid size-10 place-items-center rounded-lg bg-linear-to-br from-primary/35 to-accent/25 text-primary-fg ring-1 ring-primary-fg/25">
      {children}
    </span>
  );
}

function FeatureLink({ children }: { children: ReactNode }): ReactNode {
  return (
    <Link
      href="/register"
      className="group mt-auto inline-flex items-center gap-1 font-medium no-underline hover:underline"
    >
      {children}
      <ArrowRight
        aria-hidden="true"
        className="size-4 transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}

/**
 * Approved screen 01, refreshed with motion and a 3D hero (owner request, 2026-12-19). Static
 * content: every feature needs an account, so nothing here calls the API.
 */
export default function LandingPage(): ReactNode {
  return (
    <>
      <Suspense>
        <OAuthReturn />
      </Suspense>
      <header className="sticky top-0 z-20 border-b border-border/70 bg-[color-mix(in_oklab,var(--bg)_78%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-[1200px] items-center gap-3 px-4 md:px-6">
          <Brand />
          <nav aria-label="Page sections" className="ml-4 hidden gap-1 lg:flex">
            {NAV.map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-md px-2.5 py-2 font-medium text-muted no-underline transition-colors hover:bg-text/7 hover:text-text"
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <Link href="/login" className={buttonVariants({ variant: 'ghost' })}>
              Sign in
            </Link>
            <Link
              href="/register"
              className={`${buttonVariants({ variant: 'primary' })} max-md:hidden`}
            >
              Create account
            </Link>
          </div>
        </div>
      </header>

      <main id="main" className="relative isolate overflow-x-clip">
        <div aria-hidden="true" className="lp-aurora" />
        <div aria-hidden="true" className="lp-dots h-[46rem]" />

        <section className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 pt-10 pb-14 md:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-16 lg:pb-20">
          <div className="lp-reveal">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary-fg/30 bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-fg">
              <span
                aria-hidden="true"
                className="size-1.5 animate-pulse-dot rounded-full bg-primary-fg"
              />
              Phone safety for Ghana
            </p>
            <h1 className="mb-4 max-w-[18ch] text-[32px] leading-[38px] font-extrabold tracking-[-0.03em] text-balance md:text-[46px] md:leading-[52px]">
              Check a number, report scams, share your location{' '}
              <span className="lp-gradient-text">only by choice.</span>
            </h1>
            <p className="mb-6 max-w-[54ch] text-[15px] leading-6 text-pretty text-muted">
              TraceGH tells you which operator a Ghana number range was originally assigned to,
              shows moderated community reports, and lets you share your own location with one
              person you name, for a time you choose.
            </p>
            <div className="mb-6 flex flex-wrap gap-2.5">
              <Link
                href="/register"
                className={`${buttonVariants({ variant: 'primary' })} group h-12 px-6 text-md shadow-[0_10px_30px_-10px_var(--primary)] max-md:flex-[1_1_100%]`}
              >
                Create free account
                <ArrowRight
                  aria-hidden="true"
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                />
              </Link>
              <Link
                href="/login"
                className={`${buttonVariants()} h-12 px-6 text-md max-md:flex-[1_1_100%]`}
              >
                Sign in
              </Link>
            </div>
            <ul className="mb-5 flex flex-wrap gap-x-5 gap-y-2" aria-label="Built in">
              {TRUST.map(({ icon: Icon, text }) => (
                <li key={text} className="inline-flex items-center gap-1.5 text-sm text-muted">
                  <Icon aria-hidden="true" className="size-4 text-primary-fg" />
                  {text}
                </li>
              ))}
            </ul>
            <p className="flex max-w-[60ch] items-start gap-2 text-xs text-muted">
              <Info aria-hidden="true" className="size-4 shrink-0" />
              Proof of concept. Figures shown in the app are demo data unless they come from your
              own account.
            </p>
          </div>
          <HeroScene />
        </section>

        <section
          id="features"
          aria-labelledby="features-h"
          className="mx-auto max-w-[1200px] px-4 py-12 md:px-6"
        >
          <SectionHeading
            id="features-h"
            eyebrow="Features"
            title="Three tools, one account"
            text="Every feature needs you to be signed in, so your lookups, reports and shares stay yours."
          />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="lp-reveal">
              <TiltCard>
                <Card className="flex h-full flex-col gap-3 p-5">
                  <div className="flex items-center gap-3">
                    <FeatureIcon>
                      <Search aria-hidden="true" className="size-5" />
                    </FeatureIcon>
                    <h3 className="text-lg font-semibold">Number lookup</h3>
                  </div>
                  <p className="text-pretty text-muted">
                    Validate a Ghana number and see which operator the range was assigned to in the
                    NCA numbering plan. Numbers can be ported, so it is never shown as the current
                    carrier.
                  </p>
                  <Inset className="grid gap-2 text-xs">
                    <Row label="Number">024 000 0000</Row>
                    <Row label="Original allocation">MTN Ghana · 024</Row>
                    <Row label="Current carrier">Not available</Row>
                  </Inset>
                  <FeatureLink>Try a lookup</FeatureLink>
                </Card>
              </TiltCard>
            </div>
            <div className="lp-reveal">
              <TiltCard>
                <Card className="flex h-full flex-col gap-3 p-5">
                  <div className="flex items-center gap-3">
                    <FeatureIcon>
                      <Radio aria-hidden="true" className="size-5" />
                    </FeatureIcon>
                    <h3 className="text-lg font-semibold">Consent sharing</h3>
                  </div>
                  <p className="text-pretty text-muted">
                    Share your own device&apos;s location with one person you name, for 15 minutes
                    to 8 hours. They must accept, and you can stop at any moment.
                  </p>
                  <Inset className="grid gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary-fg/50 bg-[color-mix(in_oklab,var(--primary)_22%,var(--surface))] px-2 py-1.5">
                      <span
                        aria-hidden="true"
                        className="size-2 animate-pulse-dot rounded-full bg-primary-fg"
                      />
                      <span>
                        <strong>Sharing with Ama</strong> · 52 min left
                      </span>
                      <span className="ml-auto inline-flex h-6.5 items-center gap-1 rounded-sm bg-danger-fill px-2 text-2xs font-semibold text-white">
                        <Square aria-hidden="true" className="size-3" />
                        Stop
                      </span>
                    </div>
                    <Row label="Who sees it">One named viewer</Row>
                    <Row label="History">Only if you opt in</Row>
                  </Inset>
                  <FeatureLink>Set up sharing</FeatureLink>
                </Card>
              </TiltCard>
            </div>
            <div className="lp-reveal md:col-span-2 lg:col-span-1">
              <TiltCard>
                <Card className="flex h-full flex-col gap-3 p-5">
                  <div className="flex items-center gap-3">
                    <FeatureIcon>
                      <Flag aria-hidden="true" className="size-5" />
                    </FeatureIcon>
                    <h3 className="text-lg font-semibold">Safety reports</h3>
                  </div>
                  <p className="text-pretty text-muted">
                    Report a suspected scam number. Reports are reviewed by moderators before they
                    count, and they are allegations, not proof.
                  </p>
                  <Inset className="grid gap-2 text-xs">
                    <Row label="Signal">
                      <Badge tone="ok">No reports</Badge>
                    </Row>
                    <Row label="Signal">
                      <Badge tone="warn">Limited reports</Badge>
                    </Row>
                    <Row label="Signal">
                      <Badge tone="warn">Multiple moderated reports</Badge>
                    </Row>
                  </Inset>
                  <FeatureLink>Check or report a number</FeatureLink>
                </Card>
              </TiltCard>
            </div>
          </div>
        </section>

        <section
          id="how"
          aria-labelledby="how-h"
          className="mx-auto max-w-[1200px] px-4 py-12 md:px-6"
        >
          <SectionHeading
            id="how-h"
            eyebrow="How sharing works"
            title="You decide who, and for how long"
            text="Location sharing only ever starts from your own device, with your say-so."
          />
          <div className="relative">
            <div
              aria-hidden="true"
              className="lp-line absolute top-7 right-[16%] left-[16%] hidden h-px bg-linear-to-r from-primary-fg via-accent-fg to-primary-fg md:block"
            />
            <ol className="relative grid gap-6 md:grid-cols-3">
              {STEPS.map(({ icon: Icon, title, text }, i) => (
                <li
                  key={title}
                  className="lp-reveal relative flex flex-col items-center text-center"
                >
                  <span className="relative mb-4 grid size-14 place-items-center rounded-2xl border border-primary-fg/40 bg-surface text-primary-fg shadow-[0_12px_30px_-14px_var(--primary)]">
                    <Icon aria-hidden="true" className="size-6" />
                    <span className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-primary text-2xs font-bold text-white">
                      {i + 1}
                    </span>
                  </span>
                  <h3 className="mb-1 text-lg font-semibold">{title}</h3>
                  <p className="max-w-[32ch] text-pretty text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="privacy"
          aria-labelledby="privacy-h"
          className="mx-auto max-w-[1200px] px-4 py-12 md:px-6"
        >
          <SectionHeading
            id="privacy-h"
            eyebrow="Privacy"
            title="Private by design, not by setting"
          />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {PRIVACY.map(({ icon: Icon, title, text }) => (
              <div key={title} className="lp-reveal">
                <Card className="flex h-full flex-col gap-3 p-4 transition-[transform,border-color] duration-300 hover:-translate-y-1 hover:border-accent-fg/50">
                  <span className="grid size-9 place-items-center rounded-lg bg-accent/20 text-accent-fg">
                    <Icon aria-hidden="true" className="size-4.5" />
                  </span>
                  <span>
                    <strong className="mb-1 block text-md font-semibold">{title}</strong>
                    <span className="text-sm text-muted">{text}</span>
                  </span>
                </Card>
              </div>
            ))}
          </div>
        </section>

        <section
          id="limits"
          aria-labelledby="limits-h"
          className="mx-auto max-w-[1200px] px-4 py-12 md:px-6"
        >
          <SectionHeading
            id="limits-h"
            eyebrow="Honest limits"
            title="What TraceGH does, and what it never does"
          />
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="lp-reveal p-5">
              <h3 className="mb-3 flex items-center gap-2 text-md font-semibold">
                <ShieldCheck aria-hidden="true" className="size-5 text-primary-fg" />
                What TraceGH does
              </h3>
              <ul className="grid gap-3">
                {DOES.map((text, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <CircleCheck
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-primary-fg"
                    />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="lp-reveal p-5">
              <h3 className="mb-3 flex items-center gap-2 text-md font-semibold">
                <Ban aria-hidden="true" className="size-5 text-danger" />
                What it never does
              </h3>
              <ul className="grid gap-3">
                {NEVER.map((text) => (
                  <li key={text} className="flex items-start gap-2.5">
                    <Ban aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </section>

        <section aria-labelledby="cta-h" className="mx-auto max-w-[1200px] px-4 pt-8 pb-4 md:px-6">
          <div className="lp-reveal lp-cta">
            <div className="lp-cta-inner grid items-center gap-6 px-6 py-10 md:grid-cols-[1fr_auto] md:px-10">
              <svg
                aria-hidden="true"
                viewBox={GHANA_VIEWBOX}
                className="pointer-events-none absolute -top-10 -right-6 h-[140%] opacity-[0.12]"
                fill="none"
              >
                {GHANA_REGIONS.map((region) => (
                  <path
                    key={region.name}
                    d={region.d}
                    stroke="var(--primary-fg)"
                    strokeWidth="1.5"
                  />
                ))}
              </svg>
              <div className="relative">
                <h2
                  id="cta-h"
                  className="mb-2 text-2xl font-bold tracking-[-0.02em] md:text-[28px] md:leading-9"
                >
                  Ready to check your first number?
                </h2>
                <p className="max-w-[52ch] text-md text-muted">
                  Free to use in this proof of concept. Create an account in under a minute, and
                  delete it whenever you like.
                </p>
              </div>
              <div className="relative flex flex-wrap gap-2.5">
                <Link
                  href="/register"
                  className={`${buttonVariants({ variant: 'primary' })} group h-12 px-6 text-md max-md:flex-[1_1_100%]`}
                >
                  Create free account
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
                <Link
                  href="/login"
                  className={`${buttonVariants()} h-12 px-6 text-md max-md:flex-[1_1_100%]`}
                >
                  Sign in
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className="mt-10 border-t border-border pt-5 pb-18 text-xs text-muted">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-4 md:flex-row md:items-start md:justify-between md:px-6">
          <Brand />
          <p className="max-w-[80ch]">
            Allocation data: NCA Numbering Plan for Ghana (Nov 2021). Operator names as published
            and may have changed. Region boundaries: geoBoundaries (CC BY-SA 2.0). Map tiles:
            OpenFreeMap, © OpenStreetMap contributors.
          </p>
        </div>
      </footer>
    </>
  );
}
