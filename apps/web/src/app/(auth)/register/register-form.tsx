'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { ACCOUNT_LIMITS } from '@tracegh/constants';
import { registerSchema, type RegisterInput } from '@tracegh/validators';
import { Check, Circle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { GoogleButton, OrDivider } from '@/components/auth/google-button';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { api, ApiRequestError } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { cn } from '@/lib/cn';

/** Length-based guidance only: no score pretends to measure a passphrase it can't see. */
function strength(length: number): { label: string; level: 0 | 1 | 2 | 3 } {
  if (length === 0) return { label: 'none yet', level: 0 };
  if (length < ACCOUNT_LIMITS.passwordMinLength) return { label: 'too short', level: 1 };
  if (length < 20) return { label: 'OK', level: 2 };
  return { label: 'strong length', level: 3 };
}

/** Approved screen 03. */
export function RegisterForm(): ReactNode {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { displayName: '', email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const password = useWatch({ control: form.control, name: 'password' });
  const s = strength(password.length);

  const onSubmit = form.handleSubmit(async (values) => {
    setProblem(null);
    try {
      await api('/auth/register', { method: 'POST', body: values, noRefresh: true });
      queryClient.removeQueries({ queryKey: keys.all });
      router.replace('/overview?welcome=1');
    } catch (error: unknown) {
      if (error instanceof ApiRequestError && error.status === 409) setProblem('conflict');
      else if (error instanceof ApiRequestError && error.status === 429)
        setProblem('Too many attempts. Wait a minute and try again.');
      else if (error instanceof ApiRequestError && error.isNetwork)
        setProblem("Couldn't reach TraceGH. Check your connection.");
      else setProblem(error instanceof Error ? error.message : 'Something went wrong.');
    }
  });

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold tracking-[-0.02em]">Create your account</h1>
        <p className="text-muted">
          Already have one? <Link href="/login">Sign in</Link>
        </p>
      </div>
      {problem === 'conflict' ? (
        <Banner tone="error" title="We couldn't create an account with these details.">
          If you already have an account, <Link href="/login">sign in</Link> or{' '}
          <Link href="/recover">reset your password</Link>.
        </Banner>
      ) : problem ? (
        <Banner tone="error" title={problem} />
      ) : null}

      <GoogleButton label="Sign up with Google" />
      <OrDivider label="or use your email" />

      <form className="flex flex-col gap-3" noValidate onSubmit={(e) => void onSubmit(e)}>
        <Field
          label="Display name"
          hint={`Shown to people you share your location with. Up to ${String(ACCOUNT_LIMITS.displayNameMaxLength)} characters.`}
          error={errors.displayName ? 'Enter a display name' : undefined}
        >
          <Input
            autoComplete="name"
            maxLength={ACCOUNT_LIMITS.displayNameMaxLength}
            {...form.register('displayName')}
          />
        </Field>
        <Field
          label="Email"
          error={errors.email ? 'Enter an email address like name@example.com' : undefined}
        >
          <Input type="email" autoComplete="email" inputMode="email" {...form.register('email')} />
        </Field>
        <Field
          label="Password"
          error={
            errors.password
              ? `At least ${String(ACCOUNT_LIMITS.passwordMinLength)} characters`
              : undefined
          }
        >
          <PasswordInput
            autoComplete="new-password"
            maxLength={ACCOUNT_LIMITS.passwordMaxLength}
            {...form.register('password')}
          />
        </Field>
        <div aria-live="polite" className="-mt-1 flex flex-col gap-1.5 text-sm">
          <div className="flex items-center gap-2">
            <span className="flex flex-1 gap-1" aria-hidden="true">
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  className={cn(
                    'h-1 flex-1 rounded-full bg-border',
                    s.level >= n && (s.level === 1 ? 'bg-warning' : 'bg-primary-fg'),
                  )}
                />
              ))}
            </span>
            <span className="text-muted">
              Strength: {s.label} · {password.length} / {ACCOUNT_LIMITS.passwordMinLength}+
            </span>
          </div>
          <span className="flex items-center gap-1.5 text-muted">
            {password.length >= ACCOUNT_LIMITS.passwordMinLength ? (
              <Check aria-hidden="true" className="size-3.5 text-primary-fg" />
            ) : (
              <Circle aria-hidden="true" className="size-3.5" />
            )}
            At least {ACCOUNT_LIMITS.passwordMinLength} characters
          </span>
          <span className="text-muted">
            A few unrelated words is easy to remember and hard to guess
          </span>
        </div>
        <Button type="submit" variant="primary" block disabled={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      <p className="text-sm text-muted">
        Lookup history stays off until you turn it on, and you can export or delete your data at any
        time in Settings.
      </p>
    </>
  );
}
