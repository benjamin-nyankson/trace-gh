import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { TelecomLabScreen } from './telecom-lab-screen';

export const metadata: Metadata = { title: 'Telecom Lab (synthetic)' };

export default function LabPage(): ReactNode {
  return <TelecomLabScreen />;
}
