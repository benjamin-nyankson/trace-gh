import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ScamCheckerScreen } from './scam-checker-screen';

export const metadata: Metadata = { title: 'Scam checker' };

export default function FraudPage(): ReactNode {
  return <ScamCheckerScreen />;
}
