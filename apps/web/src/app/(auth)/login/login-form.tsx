'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { loginSchema, type LoginInput } from '@tracegh/validators';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { GoogleButton, OrDivider } from '@/components/auth/google-button';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { api, ApiRequestError } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { safeNext } from '@/lib/auth/safe-next';

type Problem =
  { kind: 'credentials' } | { kind: 'rate'; until: number } | { kind: 'other'; message: string };

const OAUTH_MESSAGES: Record<string, { title: string; text: string }> = {
  account_exists: {
    title: 'This email already has a TraceGH password.',
    text: "Sign in with your email and password below. Google wasn't linked, so nothing changed on your account.",
  },
  email_unverified: {
    title: "Google didn't confirm this email address.",
    text: 'Verify the address with Google first, or sign in with your email and password.',
  },
  account_suspended: {
    title: 'This account is suspended.',
    text: 'Ask the person who runs this TraceGH demo.',
  },
};
const OAUTH_DEFAULT = {
  title: "Google sign-in didn't complete.",
  text: 'You may have cancelled, or the sign-in link expired. Try again, or use your email and password.',
};

/** Approved screen 02. */
/** Read outside render: only called from event handlers. */
function clock(): number {
  return Date.now();
}

export function LoginForm(): ReactNode {
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const next = safeNext(params.get('next'));
  const oauthReason = params.get('auth') === 'error' ? (params.get('reason') ?? '') : null;
  const oauth = oauthReason === null ? null : (OAUTH_MESSAGES[oauthReason] ?? OAUTH_DEFAULT);

  const waiting =
    problem?.kind === 'rate' ? Math.max(0, Math.ceil((problem.until - now) / 1000)) : 0;
  useEffect(() => {
    if (waiting <= 0) return undefined;
    const id = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(id);
    };
  }, [waiting]);

  const onSubmit = form.handleSubmit(async (values) => {
    setProblem(null);
    try {
      await api('/auth/login', { method: 'POST', body: values, noRefresh: true });
      queryClient.removeQueries({ queryKey: keys.all });
      router.replace(next);
    } catch (error: unknown) {
      if (error instanceof ApiRequestError && error.status === 401) {
        setProblem({ kind: 'credentials' });
        form.setFocus('email');
      } else if (error instanceof ApiRequestError && error.status === 429) {
        const at = clock();
        setNow(at);
        setProblem({ kind: 'rate', until: at + (error.retryAfter ?? 60) * 1000 });
      } else if (error instanceof ApiRequestError && error.isNetwork) {
        setProblem({ kind: 'other', message: "Couldn't reach TraceGH. Check your connection." });
      } else {
        setProblem({
          kind: 'other',
          message: error instanceof Error ? error.message : 'Sign-in failed. Try again.',
        });
      }
    }
  });

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold tracking-[-0.02em]">Sign in</h1>
        <p className="text-muted">
          New to TraceGH? <Link href="/register">Create an account</Link>
        </p>
      </div>

      {params.get('expired') ? (
        <Banner tone="info" title="Please sign in again">
          Your session ended, either because it timed out or because you signed out on another
          device. We&apos;ve cleared your private data from this screen. Shares you started keep
          running until their end time, and you can stop them after signing in.
        </Banner>
      ) : null}
      {params.get('signedOut') ? <Banner tone="ok" title="You're signed out." /> : null}
      {params.get('deleted') ? (
        <Banner tone="ok" title="Your account was deleted.">
          Your devices, shares, trails, lookups and incidents are gone.
        </Banner>
      ) : null}
      {oauth ? (
        <Banner tone={oauthReason === 'account_exists' ? 'info' : 'warn'} title={oauth.title}>
          {oauth.text}
        </Banner>
      ) : null}
      {problem?.kind === 'credentials' ? (
        <Banner tone="error" title="Email or password is incorrect.">
          Check both and try again, or <Link href="/recover">reset your password</Link>.
        </Banner>
      ) : null}
      {problem?.kind === 'rate' && waiting > 0 ? (
        <Banner tone="warn" title="Too many sign-in attempts.">
          For your security, try again in {waiting} seconds.
        </Banner>
      ) : null}
      {problem?.kind === 'other' ? <Banner tone="error" title={problem.message} /> : null}

      <GoogleButton label="Continue with Google" />
      <OrDivider label="or sign in with email" />

      <form className="flex flex-col gap-3" noValidate onSubmit={(e) => void onSubmit(e)}>
        <Field
          label="Email"
          error={errors.email ? 'Enter an email address like name@example.com' : undefined}
        >
          <Input type="email" autoComplete="email" inputMode="email" {...form.register('email')} />
        </Field>
        <Field label="Password" error={errors.password ? 'Enter your password' : undefined}>
          <PasswordInput autoComplete="current-password" {...form.register('password')} />
        </Field>
        <div className="-mt-1 text-right text-sm">
          <Link href="/recover">Forgot password?</Link>
        </div>
        <Button type="submit" variant="primary" block disabled={isSubmitting || waiting > 0}>
          {waiting > 0
            ? `Try again in ${String(waiting)} s`
            : isSubmitting
              ? 'Signing in…'
              : 'Sign in'}
        </Button>
      </form>
      <p className="text-sm text-muted">
        We keep you signed in with secure cookies on this browser. Sign out from Settings on shared
        devices.
      </p>
    </>
  );
}
