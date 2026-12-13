import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { InvitationScreen } from './invitation-screen';

export const metadata: Metadata = { title: 'Location sharing invitation' };

export default async function InvitationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<ReactNode> {
  const { id } = await params;
  return <InvitationScreen sessionId={id} />;
}
