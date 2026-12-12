import { create } from 'zustand';

/** UI-only state (AGENTS.md: Zustand is for UI state, never server data). */
interface UiState {
  /** Desktop sidebar collapsed to icons. */
  sidebarCollapsed: boolean;
  /** Mobile navigation drawer open. */
  drawerOpen: boolean;
  toggleSidebar: () => void;
  setDrawerOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>()((set) => ({
  sidebarCollapsed: false,
  drawerOpen: false,
  toggleSidebar: () => {
    set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed }));
  },
  setDrawerOpen: (open) => {
    set({ drawerOpen: open });
  },
}));
