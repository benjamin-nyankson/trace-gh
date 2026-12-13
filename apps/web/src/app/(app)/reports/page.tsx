import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { MyReportsScreen } from './my-reports-screen';

export const metadata: Metadata = { title: 'My reports' };

export default function MyReportsPage(): ReactNode {
  return <MyReportsScreen />;
}
