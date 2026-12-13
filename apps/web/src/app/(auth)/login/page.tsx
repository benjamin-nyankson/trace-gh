import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { LOGIN_POINTS } from '@/components/auth/auth-points';
import { AuthLayout } from '@/components/shell/auth-layout';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage(): ReactNode {
  return (
    <AuthLayout heading="Welcome back. Your lookups and shares stay yours." points={LOGIN_POINTS}>
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  );
}
