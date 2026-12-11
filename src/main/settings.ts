import { app } from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SelectedModel } from '../shared/ai';

export interface EndpointProvider {
  id: string;
  name: string;
  baseURL: string;
  kind: 'local' | 'custom';
}

interface SettingsFile {
  version: 1;
  selected: SelectedModel | null;
  custom: EndpointProvider[];
}

/** Local servers that speak the OpenAI API. Their models are listed live from the server. */
export const LOCAL_PRESETS: EndpointProvider[] = [
  { id: 'ollama', name: 'Ollama', baseURL: 'http://localhost:11434/v1', kind: 'local' },
  { id: 'lmstudio', name: 'LM Studio', baseURL: 'http://localhost:1234/v1', kind: 'local' },
];

const file = () => join(app.getPath('userData'), 'settings.json');
let cache: SettingsFile | null = null;

export function getSettings(): SettingsFile {
  if (cache) return cache;
  try {
    if (existsSync(file())) cache = JSON.parse(readFileSync(file(), 'utf8')) as SettingsFile;
  } catch {
    // ignore a corrupt file
  }
  cache ??= { version: 1, selected: null, custom: [] };
  return cache;
}

export function updateSettings(patch: Partial<Omit<SettingsFile, 'version'>>): SettingsFile {
  cache = { ...getSettings(), ...patch };
  writeFileSync(file(), JSON.stringify(cache, null, 2));
  return cache;
}

export function endpointProviders(): EndpointProvider[] {
  return [...LOCAL_PRESETS, ...getSettings().custom];
}
