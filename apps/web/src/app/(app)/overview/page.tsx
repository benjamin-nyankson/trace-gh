import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { OverviewScreen } from './overview-screen';

export const metadata: Metadata = { title: 'Overview' };

export default function OverviewPage(): ReactNode {
  return <OverviewScreen />;
}
