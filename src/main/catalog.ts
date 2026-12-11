import { app } from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CatalogModel } from '../shared/ai';
import snapshot from '../../resources/models-snapshot.json';

/**
 * The model catalog comes from models.dev. A trimmed snapshot ships with the
 * app (works offline and on first launch); the full catalog is fetched in the
 * background and cached for a day.
 */

export interface RawModel {
  id: string;
  name?: string;
  reasoning?: boolean;
  release_date?: string;
  limit?: { context?: number; output?: number };
  cost?: { input?: number; output?: number };
  status?: string;
  modalities?: { input?: string[]; output?: string[] };
}

export interface RawProvider {
  id: string;
  name: string;
  npm?: string;
  api?: string;
  env?: string[];
  doc?: string;
  models: Record<string, RawModel>;
}

interface Catalog {
  source: 'live' | 'cache' | 'snapshot';
  fetchedAt?: number;
  providers: Record<string, RawProvider>;
}

/** Provider packages bundled with the app. Catalog entries using anything else are hidden. */
export const SUPPORTED_NPM = new Set([
  '@ai-sdk/anthropic',
  '@ai-sdk/openai',
  '@ai-sdk/google',
  '@ai-sdk/openai-compatible',
  '@ai-sdk/groq',
  '@ai-sdk/mistral',
  '@ai-sdk/xai',
  '@openrouter/ai-sdk-provider',
]);

/** Catalog ids that the app offers in its own way (live model lists from a local server). */
const HIDDEN = new Set(['lmstudio']);

const CACHE_TTL = 24 * 60 * 60 * 1000;
const cacheFile = () => join(app.getPath('userData'), 'models-cache.json');

function trim(all: Record<string, RawProvider>): Record<string, RawProvider> {
  const out: Record<string, RawProvider> = {};
  for (const [id, p] of Object.entries(all)) {
    if (!p?.npm || !SUPPORTED_NPM.has(p.npm) || HIDDEN.has(id)) continue;
    // Some entries need per-account values in the URL (e.g. "${ACCOUNT_ID}"); skip those.
    if (p.api?.includes('${')) continue;
    if (p.npm === '@ai-sdk/openai-compatible' && !p.api) continue;
    const models: Record<string, RawModel> = {};
    for (const [mid, m] of Object.entries(p.models ?? {})) {
      if (m.status === 'deprecated') continue;
      if (m.modalities?.output && !m.modalities.output.includes('text')) continue;
      models[mid] = {
        id: m.id ?? mid,
        name: m.name,
        reasoning: m.reasoning,
        release_date: m.release_date,
        limit: m.limit,
        cost: m.cost ? { input: m.cost.input, output: m.cost.output } : undefined,
        status: m.status,
      };
    }
    if (Object.keys(models).length === 0) continue;
    out[id] = { id, name: p.name, npm: p.npm, api: p.api, env: p.env, doc: p.doc, models };
  }
  return out;
}

let current: Catalog = {
  source: 'snapshot',
  fetchedAt: (snapshot as { fetchedAt?: number }).fetchedAt,
  providers: trim((snapshot as { providers: Record<string, RawProvider> }).providers),
};

function loadCache(): Catalog | null {
  try {
    if (!existsSync(cacheFile())) return null;
    const data = JSON.parse(readFileSync(cacheFile(), 'utf8')) as { fetchedAt: number; providers: Record<string, RawProvider> };
    return { source: 'cache', fetchedAt: data.fetchedAt, providers: data.providers };
  } catch {
    return null;
  }
}

let refreshing: Promise<void> | null = null;

/** Use the cache right away, then refresh from models.dev if it is stale. Never throws. */
export function refreshCatalog(force = false): Promise<void> {
  const cached = loadCache();
  if (cached) current = cached;
  const fresh = cached?.fetchedAt && Date.now() - cached.fetchedAt < CACHE_TTL;
  if ((fresh && !force) || process.env.HARNESS_OFFLINE_CATALOG) return Promise.resolve();
  refreshing ??= (async () => {
    try {
      const res = await fetch('https://models.dev/api.json', { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`models.dev responded ${res.status}`);
      const providers = trim((await res.json()) as Record<string, RawProvider>);
      const fetchedAt = Date.now();
      current = { source: 'live', fetchedAt, providers };
      writeFileSync(cacheFile(), JSON.stringify({ fetchedAt, providers }));
    } catch (err) {
      console.warn('[catalog] refresh failed, keeping', current.source, String(err));
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export function getCatalog(): Catalog {
  return current;
}

export function getProvider(id: string): RawProvider | undefined {
  return current.providers[id];
}

export function toCatalogModel(m: RawModel): CatalogModel {
  return {
    id: m.id,
    name: m.name ?? m.id,
    contextLimit: m.limit?.context || undefined,
    outputLimit: m.limit?.output || undefined,
    costIn: m.cost?.input,
    costOut: m.cost?.output,
    reasoning: m.reasoning,
    releaseDate: m.release_date,
    status: m.status === 'beta' ? 'beta' : undefined,
  };
}

/** Newest first, then by name. */
export function sortedModels(p: RawProvider): CatalogModel[] {
  return Object.values(p.models)
    .map(toCatalogModel)
    .sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '') || a.name.localeCompare(b.name));
}
