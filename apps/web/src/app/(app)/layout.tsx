import type { ReactNode } from 'react';
import { AppFrame } from '@/components/shell/app-frame';

/** Every signed-in page shares the app frame (sidebar, sharing bar, offline notice). */
export default function AppLayout({ children }: { children: ReactNode }): ReactNode {
  return <AppFrame>{children}</AppFrame>;
}
