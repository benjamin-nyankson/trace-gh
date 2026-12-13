import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ModerationScreen } from './moderation-screen';

export const metadata: Metadata = { title: 'Moderation' };

export default function ModerationPage(): ReactNode {
  return <ModerationScreen />;
}
