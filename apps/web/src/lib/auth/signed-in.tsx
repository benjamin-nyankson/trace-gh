'use client';

import type { UserProfileDto } from '@tracegh/types';
import { createContext, useContext } from 'react';

/** The signed-in profile, provided by the app frame. Null outside signed-in pages. */
export const SignedInContext = createContext<UserProfileDto | null>(null);

export function useSignedIn(): UserProfileDto | null {
  return useContext(SignedInContext);
}

/** For pages inside the app frame, which only renders once the profile is loaded. */
export function useProfile(): UserProfileDto {
  const profile = useContext(SignedInContext);
  if (!profile) throw new Error('useProfile must be used inside the signed-in app frame');
  return profile;
}
