import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { REGISTER_POINTS } from '@/components/auth/auth-points';
import { AuthLayout } from '@/components/shell/auth-layout';
import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: 'Create account' };

export default function RegisterPage(): ReactNode {
  return (
    <AuthLayout
      heading="One free account for lookups, reports and consent sharing."
      points={REGISTER_POINTS}
    >
      <RegisterForm />
    </AuthLayout>
  );
}
