import { useSyncExternalStore } from 'react';

/** Window-level UI state that isn't part of the learning data: palette, dialogs, theme, sidebar width. */

export type ThemePref = 'system' | 'light' | 'dark';

interface UiState {
  palette: { open: boolean; query: string };
  shortcutsOpen: boolean;
  theme: ThemePref;
  sidebarWidth: number;
}

const KEY = 'learning-harness:ui';
const SIDEBAR_MIN = 200;
const SIDEBAR_MAX = 480;

function load(): Pick<UiState, 'theme' | 'sidebarWidth'> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<UiState>;
    return {
      theme: saved.theme === 'light' || saved.theme === 'dark' ? saved.theme : 'system',
      sidebarWidth: typeof saved.sidebarWidth === 'number' ? saved.sidebarWidth : 272,
    };
  } catch {
    return { theme: 'system', sidebarWidth: 272 };
  }
}

let state: UiState = { palette: { open: false, query: '' }, shortcutsOpen: false, ...load() };
const listeners = new Set<() => void>();

function set(patch: Partial<UiState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  if ('theme' in patch || 'sidebarWidth' in patch) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ theme: state.theme, sidebarWidth: state.sidebarWidth }));
    } catch {
      /* storage blocked: keep it in memory */
    }
  }
}

export function getUi(): UiState {
  return state;
}

export function useUi<T>(selector: (s: UiState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => selector(state),
  );
}

function applyTheme(theme: ThemePref) {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
}
applyTheme(state.theme);

export const uiActions = {
  /** '' searches questions, topics and commands; '>' lists commands only. */
  openPalette: (query = '') => set({ palette: { open: true, query } }),
  closePalette: () => set({ palette: { open: false, query: '' } }),
  showShortcuts: (open = true) => set({ shortcutsOpen: open }),
  setTheme: (theme: ThemePref) => {
    applyTheme(theme);
    set({ theme });
  },
  setSidebarWidth: (w: number) => set({ sidebarWidth: Math.round(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, w))) }),
};
