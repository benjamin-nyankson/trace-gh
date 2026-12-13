import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { TelecomLabPreview } from '@/components/lab/telecom-lab-preview';
import { AppShell } from '@/components/shell/app-shell';
import { PageHeader } from '@/components/shell/page-header';

export const metadata: Metadata = { title: 'Telecom lab (synthetic) · Design system' };

/** Reference for the synthetic telecom lab: runs locally, sends nothing to any server. */
export default function TelecomLabReferencePage(): ReactNode {
  return (
    <AppShell role="USER">
      <PageHeader
        title="Telecom Lab"
        description="A sandbox that shows, with made-up towers and devices, why network positioning is approximate."
      />
      <TelecomLabPreview />
    </AppShell>
  );
}
