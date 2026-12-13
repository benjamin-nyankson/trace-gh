'use client';

import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import type { DeviceDto, DeviceEnrollmentChallengeDto } from '@tracegh/types';
import { apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';

/** Phone-number-like names are refused by the API; this catches them before sending. */
export function looksLikePhoneNumber(label: string): boolean {
  return (label.match(/\d/g) ?? []).length >= 7;
}

/**
 * Enrolls the browser in use: creates a pending device, then redeems its one-time code here,
 * which sets this browser's device credential (an HttpOnly cookie).
 */
export function useEnrollThisDevice(): UseMutationResult<DeviceDto, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (label: string) => {
      const challenge = await apiData<DeviceEnrollmentChallengeDto>('/devices', {
        method: 'POST',
        body: { label },
      });
      return apiData<DeviceDto>(`/devices/${encodeURIComponent(challenge.device.id)}/enroll`, {
        method: 'POST',
        body: { code: challenge.code },
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.devices() });
      void queryClient.invalidateQueries({ queryKey: keys.dashboard() });
    },
  });
}
