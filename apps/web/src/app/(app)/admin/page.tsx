import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminOverviewScreen } from './admin-overview-screen';

export const metadata: Metadata = { title: 'Admin overview' };

export default function AdminOverviewPage(): ReactNode {
  return <AdminOverviewScreen />;
}
