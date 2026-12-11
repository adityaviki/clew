import type { HarnessBridge } from '../../../shared/ai';

declare global {
  interface Window {
    /** Present only in the desktop app (set by the preload script). */
    harness?: HarnessBridge;
  }
}

export const harness: HarnessBridge | undefined = typeof window !== 'undefined' ? window.harness : undefined;
export const isDesktop = Boolean(harness);

/** ipcRenderer.invoke wraps errors as "Error invoking remote method 'x': Error: msg". Keep the msg. */
export function cleanError(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  return text.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '');
}
