import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SubmitReportScreen } from './submit-report-screen';

export const metadata: Metadata = { title: 'Report a number' };

export default function SubmitReportPage(): ReactNode {
  return <SubmitReportScreen />;
}
