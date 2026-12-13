import {
  ArrowRight,
  Ban,
  CircleCheck,
  Database,
  EyeOff,
  Flag,
  Info,
  MapPinOff,
  Radio,
  Search,
  ShieldCheck,
  Square,
  UserX,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { OAuthReturn } from '@/components/landing/oauth-return';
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

/** Approved screen 01. Static: every feature needs an account, so nothing here calls the API. */
export default function LandingPage(): ReactNode {
  return (
    <>
      <Suspense>
        <OAuthReturn />
      </Suspense>
      <header className="sticky top-0 z-10 border-b border-border bg-[color-mix(in_oklab,var(--bg)_92%,transparent)] backdrop-blur-sm">
        <div className="mx-auto flex h-15 max-w-[1200px] items-center gap-3 px-4 md:px-6">
          <Brand />
          <nav aria-label="Page sections" className="ml-4 hidden gap-1 md:flex">
            {[
              ['#features', 'Features'],
              ['#privacy', 'Privacy'],
              ['#limits', "What it can't do"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-md px-2.5 py-2 font-medium text-muted no-underline hover:bg-text/7 hover:text-text"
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

      <main id="main" className="mx-auto max-w-[1200px] px-4 md:px-6">
        <section className="grid items-start gap-6 pt-7 pb-7 lg:grid-cols-[1.25fr_1fr] lg:pt-10">
          <div>
            <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary-fg">
              <ShieldCheck aria-hidden="true" className="size-4" />
              Phone safety for Ghana
            </p>
            <h1 className="mb-3 max-w-[18ch] text-[26px] leading-8 font-bold tracking-[-0.02em] text-balance md:text-[32px] md:leading-10">
              Check a number, report scams, share your location only by choice.
            </h1>
            <p className="mb-5 max-w-[56ch] text-md leading-6 text-pretty text-muted">
              TraceGH tells you which operator a Ghana number range was originally assigned to,
              shows moderated community reports, and lets you share your own location with one
              person you name, for a time you choose.
            </p>
            <div className="mb-4 flex flex-wrap gap-2">
              <Link
                href="/register"
                className={`${buttonVariants({ variant: 'primary' })} h-11 px-5 max-md:flex-[1_1_100%]`}
              >
                Create free account
              </Link>
              <Link
                href="/login"
                className={`${buttonVariants()} h-11 px-5 max-md:flex-[1_1_100%]`}
              >
                Sign in
              </Link>
            </div>
            <p className="flex max-w-[60ch] items-start gap-2 text-xs text-muted">
              <Info aria-hidden="true" className="size-4 shrink-0" />
              Proof of concept. Figures shown in the app are demo data unless they come from your
              own account.
            </p>
          </div>
          <div className="grid gap-3" id="limits">
            <Card>
              <h2 className="mb-2.5 text-sm font-semibold">What TraceGH does</h2>
              <ul className="grid gap-2">
                {[
                  <>
                    Checks the format of a Ghana number and shows the operator its range was{' '}
                    <strong>originally assigned</strong> to, from a dated NCA source
                  </>,
                  <>
                    Shows how many <strong>moderated</strong> community reports a number has
                  </>,
                  <>
                    Shares <strong>your own device&apos;s</strong> location with one named person,
                    with your consent, until you stop or time runs out
                  </>,
                ].map((text, i) => (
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
            <Card>
              <h2 className="mb-2.5 text-sm font-semibold">What it never does</h2>
              <ul className="grid gap-2">
                {[
                  'Find where a phone number or its owner is',
                  'Reveal who owns a number, or its current carrier',
                  'Track anyone without their knowledge',
                ].map((text) => (
                  <li key={text} className="flex items-start gap-2.5">
                    <Ban aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </section>

        <section id="features" aria-labelledby="features-h">
          <div className="my-3 flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="features-h" className="text-lg font-semibold tracking-[-0.01em]">
              Three tools, one account
            </h2>
            <p className="text-muted">Every feature needs you to be signed in.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            <Card className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-md bg-primary/22 text-primary-fg">
                  <Search aria-hidden="true" className="size-4.5" />
                </span>
                <h3 className="text-md font-semibold">Number lookup</h3>
              </div>
              <p className="text-pretty text-muted">
                Validate a Ghana number and see which operator the range was assigned to in the NCA
                numbering plan. Numbers can be ported, so it is never shown as the current carrier.
              </p>
              <Inset className="grid gap-2 text-xs">
                <Row label="Number">024 000 0000</Row>
                <Row label="Original allocation">MTN Ghana · 024</Row>
                <Row label="Current carrier">Not available</Row>
              </Inset>
              <Link href="/register" className="mt-auto inline-flex items-center gap-1 font-medium">
                Try a lookup <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Card>
            <Card className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-md bg-primary/22 text-primary-fg">
                  <Radio aria-hidden="true" className="size-4.5" />
                </span>
                <h3 className="text-md font-semibold">Consent sharing</h3>
              </div>
              <p className="text-pretty text-muted">
                Share your own device&apos;s location with one person you name, for 15 minutes to 8
                hours. They must accept, and you can stop at any moment.
              </p>
              <Inset className="grid gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary-fg/50 bg-[color-mix(in_oklab,var(--primary)_22%,var(--surface))] px-2 py-1.5">
                  <span aria-hidden="true" className="size-2 rounded-full bg-primary-fg" />
                  <span>
                    <strong>Sharing with Ama</strong> · 52 min left
                  </span>
                  <span className="ml-auto inline-flex h-6.5 items-center gap-1 rounded-sm bg-danger-fill px-2 text-2xs font-semibold text-white">
                    <Square aria-hidden="true" className="size-3" />
                    Stop
                  </span>
                </div>
                <Row label="Who sees it">One named viewer</Row>
                <Row label="How long">15 min, 1 h, 4 h or 8 h</Row>
                <Row label="History">Only if you opt in</Row>
              </Inset>
              <Link href="/register" className="mt-auto inline-flex items-center gap-1 font-medium">
                Set up sharing <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Card>
            <Card className="flex flex-col gap-3 md:col-span-2 lg:col-span-1">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-md bg-primary/22 text-primary-fg">
                  <Flag aria-hidden="true" className="size-4.5" />
                </span>
                <h3 className="text-md font-semibold">Safety reports</h3>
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
              <Link href="/register" className="mt-auto inline-flex items-center gap-1 font-medium">
                Check or report a number <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Card>
          </div>
        </section>

        <section id="privacy" aria-labelledby="privacy-h" className="mt-6 mb-2">
          <h2 id="privacy-h" className="sr-only">
            How your data is handled
          </h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {PRIVACY.map(({ icon: Icon, title, text }) => (
              <Card key={title} className="flex items-start gap-2.5 p-3">
                <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-fg" />
                <span>
                  <strong className="mb-0.5 block font-semibold">{title}</strong>
                  <span className="text-xs text-muted">{text}</span>
                </span>
              </Card>
            ))}
          </div>
        </section>
      </main>
      <footer className="mt-7 border-t border-border pt-4 pb-18 text-xs text-muted">
        <div className="mx-auto max-w-[1200px] px-4 md:px-6">
          Allocation data: NCA Numbering Plan for Ghana (Nov 2021). Operator names as published and
          may have changed. Region boundaries: geoBoundaries (CC BY-SA 2.0). Map tiles: OpenFreeMap,
          © OpenStreetMap contributors.
        </div>
      </footer>
    </>
  );
}
