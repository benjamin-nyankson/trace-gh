import { ArrowLeft, MailX } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { RECOVERY_POINTS } from '@/components/auth/auth-points';
import { AuthLayout } from '@/components/shell/auth-layout';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Account recovery' };

/**
 * Approved screen 04, "not available in this demo" state: no email service is configured, so
 * no reset link can be sent and the page says so instead of pretending.
 */
export default function RecoverPage(): ReactNode {
  return (
    <AuthLayout heading="Get back into your account safely." points={RECOVERY_POINTS}>
      <Link href="/login" className="inline-flex items-center gap-1.5 self-start text-sm">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to sign in
      </Link>
      <Card className="flex flex-col gap-3">
        <span className="grid size-10 place-items-center rounded-full border border-border bg-inset text-warning">
          <MailX aria-hidden="true" className="size-5" />
        </span>
        <h1 className="text-xl font-semibold">Password reset isn&apos;t available in this demo</h1>
        <p className="text-muted">
          This proof of concept has no email service set up, so we can&apos;t send you a reset link.
          We won&apos;t pretend to send one.
        </p>
        <div>
          <h2 className="font-semibold">What you can do</h2>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
            <li>
              If you signed up with Google, <a href="/api/v1/auth/google">Continue with Google</a>.
              There&apos;s no password to reset.
            </li>
            <li>Otherwise, ask the person running this demo to reset your account.</li>
          </ul>
        </div>
        <Link href="/login" className={buttonVariants({ variant: 'primary' })}>
          Back to sign in
        </Link>
        <p className="text-xs text-muted">
          Code <code className="font-mono">EMAIL_DELIVERY_NOT_CONFIGURED</code>
        </p>
      </Card>
    </AuthLayout>
  );
}
