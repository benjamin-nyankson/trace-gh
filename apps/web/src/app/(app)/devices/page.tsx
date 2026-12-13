import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DevicesScreen } from './devices-screen';

export const metadata: Metadata = { title: 'My devices' };

export default function DevicesPage(): ReactNode {
  return <DevicesScreen />;
}
