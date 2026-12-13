import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import type { ReactNode } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

/** 404 (approved screen 23, not-found state). */
export default function NotFound(): ReactNode {
  return (
    <main id="main" className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-lg rounded-lg border border-border bg-surface">
        <EmptyState
          icon={FileQuestion}
          title="We couldn't find that page"
          actions={
            <>
              <Link href="/overview" className={buttonVariants({ variant: 'primary' })}>
                Go to Overview
              </Link>
              <Link href="/" className={buttonVariants()}>
                Home page
              </Link>
            </>
          }
        >
          <p>
            The link may be wrong, or the page may have moved. Ended shares, expired invitations and
            deleted reports also lead here.
          </p>
        </EmptyState>
      </div>
    </main>
  );
}
