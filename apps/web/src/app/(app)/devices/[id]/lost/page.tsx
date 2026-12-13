import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { LostDeviceScreen } from './lost-device-screen';

export const metadata: Metadata = { title: 'Lost device' };

export default async function LostDevicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<ReactNode> {
  const { id } = await params;
  return <LostDeviceScreen deviceId={id} />;
}
