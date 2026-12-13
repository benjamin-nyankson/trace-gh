'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { keys } from '@/lib/api/keys';

/**
 * The API sends Google sign-in back to this site's home page with `?auth=success` or
 * `?auth=error&reason=…`. Success goes to the Overview; errors go to the sign-in page, which
 * explains them.
 */
export function OAuthReturn(): ReactNode {
  const params = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const auth = params.get('auth');
  const reason = params.get('reason');
  useEffect(() => {
    if (auth === 'success') {
      queryClient.removeQueries({ queryKey: keys.all });
      router.replace('/overview');
    } else if (auth === 'error') {
      const safeReason = /^[a-z_]{1,40}$/.test(reason ?? '') ? (reason ?? '') : 'oauth_failed';
      router.replace(`/login?auth=error&reason=${safeReason}`);
    }
  }, [auth, reason, router, queryClient]);
  return null;
}
