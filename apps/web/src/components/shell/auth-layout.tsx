import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Brand } from './brand';

export interface AuthPoint {
  icon: LucideIcon;
  title: string;
  text: string;
}

/**
 * Sign-in, register and recovery layout (approved screens 02–04): a side panel with privacy
 * points from 1024px up, and the form on the right. Below 1024px only the form is shown.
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
    <div className="grid min-h-dvh lg:grid-cols-[minmax(320px,440px)_minmax(0,1fr)]">
      <aside className="hidden flex-col gap-6 border-r border-border bg-sidebar px-8 py-6 lg:flex">
        <Link href="/" className="no-underline" aria-label="TraceGH home">
          <Brand />
        </Link>
        <h2 className="text-xl font-semibold tracking-[-0.015em] text-balance">{heading}</h2>
        <ul className="grid gap-3">
          {points.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-2.5">
              <Icon aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-primary-fg" />
              <span className="text-muted">
                <strong className="block font-semibold text-text">{title}</strong>
                {text}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-auto text-xs text-muted">
          Proof of concept · Data: NCA numbering plan (Nov 2021)
        </p>
      </aside>
      <main id="main" className="flex flex-col px-4 pt-3 pb-18 md:px-6 md:pt-4">
        <div className="flex min-h-11 items-center justify-end gap-2">
          <Link href="/" className="mr-auto no-underline lg:hidden" aria-label="TraceGH home">
            <Brand />
          </Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-[400px] flex-col gap-4 py-4 md:my-auto md:py-6">
          {children}
        </div>
      </main>
    </div>
  );
}
