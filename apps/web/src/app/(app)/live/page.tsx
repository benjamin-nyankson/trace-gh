import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { LiveTrackingScreen } from './live-tracking-screen';

export const metadata: Metadata = { title: 'Live Tracking' };

export default function LivePage(): ReactNode {
  return <LiveTrackingScreen />;
}
