import { create } from 'zustand';
import type { SharerState } from '@/lib/sharing/position-sharer';

export type MapLayerId = 'regions' | 'roads';

/** UI-only state (AGENTS.md: Zustand is for UI state, never server data). */
interface UiState {
  /** Desktop sidebar collapsed to icons. */
  sidebarCollapsed: boolean;
  /** Mobile navigation drawer open. */
  drawerOpen: boolean;
  /** Map layer toggles, shared by the sidebar and the in-map layers menu. */
  mapLayers: Record<MapLayerId, boolean>;
  /** The tile service is unreachable and the map shows region outlines only. */
  mapBaseOffline: boolean;
  /** State of this browser's location sender for the session it is sharing, if any. */
  sharer: { sessionId: string; state: SharerState } | null;
  /** A page with a map is open: the sidebar shows the map layer list. */
  mapPage: boolean;
  /**
   * A number carried from a lookup into the report form, kept in memory only (never in the URL,
   * so it stays out of browser history and server logs). Cleared once the form reads it.
   */
  reportDraftNumber: string | null;
  setReportDraftNumber: (number: string | null) => void;
  setMapPage: (on: boolean) => void;
  setSharer: (sharer: { sessionId: string; state: SharerState } | null) => void;
  toggleSidebar: () => void;
  setDrawerOpen: (open: boolean) => void;
  setMapLayer: (id: MapLayerId, on: boolean) => void;
  setMapBaseOffline: (offline: boolean) => void;
}

export const useUiStore = create<UiState>()((set) => ({
  sidebarCollapsed: false,
  drawerOpen: false,
  mapLayers: { regions: true, roads: true },
  mapBaseOffline: false,
  sharer: null,
  mapPage: false,
  reportDraftNumber: null,
  setReportDraftNumber: (number) => {
    set({ reportDraftNumber: number });
  },
  setMapPage: (on) => {
    set({ mapPage: on });
  },
  setSharer: (sharer) => {
    set({ sharer });
  },
  toggleSidebar: () => {
    set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed }));
  },
  setDrawerOpen: (open) => {
    set({ drawerOpen: open });
  },
  setMapLayer: (id, on) => {
    set((s) => ({ mapLayers: { ...s.mapLayers, [id]: on } }));
  },
  setMapBaseOffline: (offline) => {
    set({ mapBaseOffline: offline });
  },
}));
