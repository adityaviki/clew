// Refreshes resources/models-snapshot.json from https://models.dev/api.json.
// The snapshot keeps only the popular providers, so the app has a usable
// catalog offline and on first launch; the full catalog is fetched at runtime.
//
//   node scripts/update-models-snapshot.mjs

import { writeFile } from 'node:fs/promises';

const POPULAR = ['anthropic', 'openai', 'google', 'openrouter', 'groq', 'mistral', 'xai', 'deepseek'];
const PROVIDER_FIELDS = ['id', 'name', 'npm', 'api', 'env', 'doc'];
const MODEL_FIELDS = ['id', 'name', 'reasoning', 'release_date', 'limit', 'cost', 'status', 'modalities'];

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

const res = await fetch('https://models.dev/api.json', { signal: AbortSignal.timeout(30_000) });
if (!res.ok) throw new Error(`models.dev responded ${res.status}`);
const all = await res.json();

const providers = {};
for (const id of POPULAR) {
  const p = all[id];
  if (!p) {
    console.warn(`skipping ${id}: not in catalog`);
    continue;
  }
  const models = {};
  for (const [mid, m] of Object.entries(p.models ?? {})) {
    if (m.status === 'deprecated') continue;
    if (m.modalities?.output && !m.modalities.output.includes('text')) continue;
    models[mid] = pick(m, MODEL_FIELDS);
  }
  providers[id] = { ...pick(p, PROVIDER_FIELDS), models };
}

const out = new URL('../resources/models-snapshot.json', import.meta.url);
await writeFile(out, `${JSON.stringify({ fetchedAt: Date.now(), providers })}\n`);
const count = Object.values(providers).reduce((n, p) => n + Object.keys(p.models).length, 0);
console.log(`wrote ${Object.keys(providers).length} providers, ${count} models → ${out.pathname}`);
