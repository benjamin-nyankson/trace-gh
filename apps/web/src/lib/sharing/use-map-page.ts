'use client';

import { useEffect } from 'react';
import { useUiStore } from '@/stores/ui-store';

/** Pages with a map call this so the sidebar shows the map layer list while they are open. */
export function useMapPage(): void {
  const setMapPage = useUiStore((s) => s.setMapPage);
  useEffect(() => {
    setMapPage(true);
    return () => {
      setMapPage(false);
    };
  }, [setMapPage]);
}
