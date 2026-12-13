import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ShareLocationScreen } from './share-location-screen';

export const metadata: Metadata = { title: 'Share my location' };

export default function ShareLocationPage(): ReactNode {
  return <ShareLocationScreen />;
}
