import Link from 'next/link';
import type { ReactNode } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { Brand } from '@/components/shell/brand';
import { ThemeToggle } from '@/components/theme/theme-toggle';

/**
 * Placeholder home page. The approved landing page (screen 01) is built with its feature phase;
 * Phase 4 delivers the design system, reviewable at /design-system.
 */
export default function HomePage(): ReactNode {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 p-6">
      <div className="flex items-center justify-between">
        <Brand />
        <ThemeToggle />
      </div>
      <h1 className="text-2xl font-semibold">
        Phone lookup, safety reports and consent-based sharing for Ghana
      </h1>
      <p className="text-muted">
        A phone number is never used to locate or identify a person. Location sharing only happens
        when the person sharing chooses it, and it always ends.
      </p>
      <div>
        <Link href="/design-system" className={buttonVariants({ variant: 'primary' })}>
          Open the design system
        </Link>
      </div>
    </main>
  );
}
