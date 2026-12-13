'use client';

import { LogOut } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { MapLayersSection } from '@/components/map/map-layers';
import { PageError } from '@/components/states/error-state';
import { OfflineBanner } from '@/components/states/offline-banner';
import { SharingEngine } from '@/components/sharing/sharing-engine';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe, useSignOut } from '@/lib/auth/session';
import { SignedInContext } from '@/lib/auth/signed-in';
import { useSessions } from '@/lib/queries';
import { useOnline } from '@/lib/use-online';
import { useUiStore } from '@/stores/ui-store';
import { AppShell } from './app-shell';

/**
 * Signed-in frame for every app page: loads the profile, sends signed-out visitors to sign in
 * (returning them afterwards), shows the offline notice and the persistent sharing bar, and
 * puts the account and sign-out control in the sidebar footer.
 */
export function AppFrame({ children }: { children: ReactNode }): ReactNode {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const online = useOnline();
  const { signOut, pending } = useSignOut();
  const signedIn = me.data ?? null;
  const sessions = useSessions(signedIn !== null);
  const mapPage = useUiStore((s) => s.mapPage);
  const sharingEndsAt =
    sessions.data?.find((s) => s.role === 'OWNER' && s.status === 'ACTIVE')?.expiresAt ?? null;

  useEffect(() => {
    if (me.isSuccess && me.data === null) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [me.isSuccess, me.data, pathname, router]);

  if (me.isError && !signedIn) {
    return (
      <main id="main" className="mx-auto max-w-2xl p-4">
        <PageError
          error={me.error}
          onRetry={() => {
            void me.refetch();
          }}
        />
      </main>
    );
  }

  if (!signedIn) {
    return (
      <div className="flex min-h-dvh" aria-busy="true">
        <div className="hidden w-[220px] border-r border-border bg-sidebar md:block" />
        <main id="main" className="flex flex-1 flex-col gap-3 p-4">
          <span className="sr-only">Loading</span>
          <Skeleton className="h-8 w-60" />
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-22" />
            ))}
          </div>
          <Skeleton className="h-96" />
        </main>
      </div>
    );
  }

  return (
    <SignedInContext.Provider value={signedIn}>
      <AppShell
        role={signedIn.role}
        sidebarExtra={mapPage ? <MapLayersSection /> : undefined}
        banner={
          <>
            {online ? null : <OfflineBanner sharingEndsAt={sharingEndsAt} />}
            <SharingEngine />
          </>
        }
        sidebarFooter={
          <>
            <span className="truncate font-semibold text-text" title={signedIn.displayName}>
              {signedIn.displayName}
            </span>
            <span className="truncate">
              {signedIn.role === 'USER'
                ? 'Signed in'
                : signedIn.role === 'ADMIN'
                  ? 'Admin'
                  : 'Moderator'}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="justify-start px-0"
              disabled={pending}
              onClick={signOut}
            >
              <LogOut aria-hidden="true" />
              Sign out
            </Button>
          </>
        }
      >
        {children}
      </AppShell>
    </SignedInContext.Provider>
  );
}
