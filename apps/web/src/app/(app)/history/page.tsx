import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { HistoryScreen } from './history-screen';

export const metadata: Metadata = { title: 'Location history' };

export default function HistoryPage(): ReactNode {
  return <HistoryScreen />;
}
