import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AuditLogsScreen } from './audit-logs-screen';

export const metadata: Metadata = { title: 'Audit logs' };

export default function AuditLogsPage(): ReactNode {
  return <AuditLogsScreen />;
}
