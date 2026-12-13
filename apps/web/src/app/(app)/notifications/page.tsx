import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { NotificationsScreen } from './notifications-screen';

export const metadata: Metadata = { title: 'Notifications' };

export default function NotificationsPage(): ReactNode {
  return <NotificationsScreen />;
}
