'use client';

import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import type { UserProfileDto } from '@tracegh/types';
import { useRouter } from 'next/navigation';
import { api, apiData, ApiRequestError } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';

/** The signed-in user's profile; `null` data means signed out (401). */
export function useMe(): UseQueryResult<UserProfileDto | null> {
  return useQuery({
    queryKey: keys.me(),
    queryFn: async () => {
      try {
        return await apiData<UserProfileDto>('/me');
      } catch (error: unknown) {
        if (error instanceof ApiRequestError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });
}

/** Signs out, clears every private query, and returns to the sign-in page. */
export function useSignOut(): { signOut: () => void; pending: boolean } {
  const queryClient = useQueryClient();
  const router = useRouter();
  const mutation = useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST', noRefresh: true }),
    onSettled: () => {
      queryClient.removeQueries({ queryKey: keys.all });
      router.replace('/login?signedOut=1');
    },
  });
  return {
    signOut: () => {
      mutation.mutate();
    },
    pending: mutation.isPending,
  };
}
