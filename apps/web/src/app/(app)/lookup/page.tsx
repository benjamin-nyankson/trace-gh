import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { LookupScreen } from './lookup-screen';

export const metadata: Metadata = { title: 'Phone Lookup' };

export default function LookupPage(): ReactNode {
  return <LookupScreen />;
}
