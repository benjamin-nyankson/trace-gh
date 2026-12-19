import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { HeroScene } from '@/components/landing/hero-scene';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Brand } from './brand';

export interface AuthPoint {
  icon: LucideIcon;
  title: string;
  text: string;
}

/**
 * Sign-in, register and recovery layout (approved screens 02–04, restyled 2026-12-19 to match the
 * refreshed landing page): a side panel with a compact 3D map and privacy points from 1024px up,
 * and the form in a frosted card on the right. Below 1024px only the form is shown.
 */
export function AuthLayout({
  heading,
  points,
  children,
}: {
  heading: string;
  points: readonly AuthPoint[];
  children: ReactNode;
}): ReactNode {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(380px,500px)_minmax(0,1fr)]">
      <aside className="relative isolate hidden flex-col gap-5 overflow-hidden border-r border-border bg-sidebar px-8 py-6 lg:flex">
        <div aria-hidden="true" className="lp-aurora" />
        <div aria-hidden="true" className="lp-dots" />
        <Link href="/" className="self-start no-underline">
          <Brand />
          <span className="sr-only">, home page</span>
        </Link>
        <div className="lp-in">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-primary-fg/30 bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-fg">
            <span
              aria-hidden="true"
              className="size-1.5 animate-pulse-dot rounded-full bg-primary-fg"
            />
            Phone safety for Ghana
          </p>
          <h2 className="text-2xl font-extrabold tracking-[-0.025em] text-balance">{heading}</h2>
        </div>
        <HeroScene compact />
        <ul className="grid gap-2.5">
          {points.map(({ icon: Icon, title, text }, i) => (
            <li
              key={title}
              className="lp-in flex items-start gap-3 rounded-lg border border-border/80 bg-[color-mix(in_oklab,var(--surface)_70%,transparent)] p-3 backdrop-blur-sm"
              style={{ '--d': `${String(0.25 + i * 0.12)}s` } as CSSProperties}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-md bg-linear-to-br from-primary/35 to-accent/25 text-primary-fg ring-1 ring-primary-fg/25">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <span className="text-sm text-muted">
                <strong className="block text-base font-semibold text-text">{title}</strong>
                {text}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-auto text-xs text-muted">
          Proof of concept · Data: NCA numbering plan (Nov 2021)
        </p>
      </aside>
      <main
        id="main"
        className="relative isolate flex flex-col overflow-x-clip px-4 pt-3 pb-18 md:px-6 md:pt-4"
      >
        <div aria-hidden="true" className="lp-aurora opacity-60" />
        <div className="flex min-h-11 items-center justify-end gap-2">
          <Link href="/" className="mr-auto no-underline lg:hidden">
            <Brand />
            <span className="sr-only">, home page</span>
          </Link>
          <Link
            href="/"
            className="group mr-auto hidden items-center gap-1.5 text-sm font-medium text-muted no-underline hover:text-text lg:inline-flex"
          >
            <ArrowLeft
              aria-hidden="true"
              className="size-4 transition-transform group-hover:-translate-x-0.5"
            />
            Back to home
          </Link>
          <ThemeToggle />
        </div>
        <div className="lp-in lp-auth-card mx-auto my-4 flex w-full max-w-[440px] flex-col gap-4 md:my-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
