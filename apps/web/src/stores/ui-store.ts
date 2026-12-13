import { create } from 'zustand';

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
