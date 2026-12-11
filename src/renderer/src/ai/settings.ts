import { useSyncExternalStore } from 'react';
import type { SelectedModel } from '../../../shared/ai';
import { harness } from './bridge';

/**
 * Which model answers questions, and whether the settings dialog is open.
 * The source of truth lives in the main process; this mirrors it for the UI.
 */
interface AiUiState {
  selected: SelectedModel | null;
  loaded: boolean;
  settingsOpen: boolean;
}

let state: AiUiState = { selected: null, loaded: !harness, settingsOpen: false };
const listeners = new Set<() => void>();

function set(patch: Partial<AiUiState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function getAi(): AiUiState {
  return state;
}

export function useAi<T>(selector: (s: AiUiState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => selector(state),
  );
}

export const aiActions = {
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  setSelected: (selected: SelectedModel | null) => set({ selected }),
};

if (harness) {
  harness.ai
    .getSettings()
    .then((s) => set({ selected: s.selected, loaded: true }))
    .catch(() => set({ loaded: true }));
}

export function modelLabel(selected: SelectedModel | null): { provider: string; name: string } {
  return selected ? { provider: selected.providerName, name: selected.modelName } : { provider: 'Demo', name: 'Example answers' };
}
