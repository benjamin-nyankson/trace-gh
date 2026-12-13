'use client';

import '@/lib/zod-config';
import { QueryClientProvider } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { onSessionExpired } from '@/lib/api/client';
import { watchSystemTheme } from '@/lib/theme';
import { keys } from '@/lib/api/keys';
import { makeQueryClient } from '@/lib/api/query-client';

/**
 * Server state (TanStack Query) for the whole app. When the sign-in ends, every private query
 * is removed from memory immediately (screen 23: private data cleared on session expiry).
 */
export function Providers({ children }: { children: ReactNode }): ReactNode {
  const [queryClient] = useState(makeQueryClient);
  const router = useRouter();

  useEffect(() => watchSystemTheme(), []);
  useEffect(
    () =>
      onSessionExpired(() => {
        queryClient.removeQueries({ queryKey: keys.all });
        const here = window.location.pathname;
        if (!['/login', '/register', '/recover', '/'].includes(here)) {
          router.replace(`/login?expired=1&next=${encodeURIComponent(here)}`);
        }
      }),
    [queryClient, router],
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
