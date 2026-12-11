import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogle } from '@ai-sdk/google';
import { createGroq } from '@ai-sdk/groq';
import { createMistral } from '@ai-sdk/mistral';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { createXai } from '@ai-sdk/xai';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import type { LanguageModel } from 'ai';
import type { CatalogModel, ModelList, ModelRef, ProviderInfo, ProviderList, SelectedModel } from '../../shared/ai';
import { getCatalog, getProvider, sortedModels, type RawProvider } from '../catalog';
import { getKey, isStorageSecure, savedKeyHint } from '../secrets';
import { endpointProviders, type EndpointProvider } from '../settings';
import { HarnessError, toAiError } from './errors';

const POPULAR = ['anthropic', 'openai', 'google', 'openrouter', 'groq', 'mistral', 'xai', 'deepseek'];

/** Where to create a key, for the providers people most often start with. */
const KEY_URLS: Record<string, string> = {
  anthropic: 'https://console.anthropic.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
  google: 'https://aistudio.google.com/apikey',
  openrouter: 'https://openrouter.ai/keys',
  groq: 'https://console.groq.com/keys',
};

/** A key from the environment (e.g. ANTHROPIC_API_KEY) works when none is saved. */
function envKey(env: string[] = []): { name: string; value: string } | undefined {
  for (const name of env) {
    const value = process.env[name];
    if (value) return { name, value };
  }
  return undefined;
}

async function apiKeyFor(id: string, env?: string[]): Promise<string | undefined> {
  return (await getKey(id)) ?? envKey(env)?.value;
}

function catalogInfo(p: RawProvider): ProviderInfo {
  const saved = savedKeyHint(p.id);
  const fromEnv = saved ? undefined : envKey(p.env);
  return {
    id: p.id,
    name: p.name,
    kind: 'catalog',
    popular: POPULAR.includes(p.id),
    baseURL: p.api,
    docUrl: p.doc,
    keyUrl: KEY_URLS[p.id],
    needsKey: true,
    hasKey: Boolean(saved ?? fromEnv),
    keyHint: saved ?? (fromEnv ? `from $${fromEnv.name}` : undefined),
    modelCount: Object.keys(p.models).length,
  };
}

function endpointInfo(e: EndpointProvider): ProviderInfo {
  const hint = savedKeyHint(e.id);
  return {
    id: e.id,
    name: e.name,
    kind: e.kind,
    baseURL: e.baseURL,
    needsKey: false,
    hasKey: Boolean(hint),
    keyHint: hint,
  };
}

export async function listProviders(): Promise<ProviderList> {
  const catalog = getCatalog();
  const rank = (id: string) => (POPULAR.includes(id) ? POPULAR.indexOf(id) : POPULAR.length);
  const fromCatalog = Object.values(catalog.providers)
    .map(catalogInfo)
    .sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name));
  return {
    providers: [...endpointProviders().map(endpointInfo), ...fromCatalog],
    catalogSource: catalog.source,
    catalogUpdatedAt: catalog.fetchedAt,
    keyStorageSecure: await isStorageSecure(),
  };
}

/** Ask an OpenAI-compatible server which models it has (Ollama, LM Studio, vLLM, …). */
async function fetchServerModels(e: EndpointProvider): Promise<CatalogModel[]> {
  const key = await getKey(e.id);
  const res = await fetch(`${e.baseURL.replace(/\/+$/, '')}/models`, {
    headers: key ? { Authorization: `Bearer ${key}` } : {},
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    throw new HarnessError(res.status === 401 || res.status === 403 ? 'auth' : 'unknown', `${e.name} responded ${res.status}.`);
  }
  const body = (await res.json()) as { data?: { id: string }[]; models?: { id?: string; name?: string }[] };
  const ids = body.data?.map((m) => m.id) ?? body.models?.map((m) => m.id ?? m.name ?? '') ?? [];
  return ids.filter(Boolean).map((id) => ({ id, name: id }));
}

export async function listModels(providerId: string): Promise<ModelList> {
  const endpoint = endpointProviders().find((e) => e.id === providerId);
  if (endpoint) {
    try {
      return { models: await fetchServerModels(endpoint) };
    } catch (err) {
      const error = toAiError(err);
      if (error.kind === 'network' || error.kind === 'unknown') {
        error.message =
          endpoint.kind === 'local'
            ? `Couldn't reach ${endpoint.name} at ${endpoint.baseURL}. Is it running?`
            : `Couldn't reach ${endpoint.baseURL}. ${error.message}`;
      }
      return { models: [], error };
    }
  }
  const p = getProvider(providerId);
  return { models: p ? sortedModels(p) : [] };
}

/** Validate a choice and fill in the display names stored with it. */
export function describeSelection(ref: ModelRef): SelectedModel {
  const endpoint = endpointProviders().find((e) => e.id === ref.providerId);
  if (endpoint) return { ...ref, providerName: endpoint.name, modelName: ref.modelId };
  const p = getProvider(ref.providerId);
  if (!p) throw new HarnessError('config', `Unknown provider “${ref.providerId}”.`);
  const m = p.models[ref.modelId];
  if (!m) throw new HarnessError('model', `${p.name} has no model “${ref.modelId}”.`);
  return { ...ref, providerName: p.name, modelName: m.name ?? m.id, contextLimit: m.limit?.context };
}

export function outputLimit(ref: ModelRef): number | undefined {
  return getProvider(ref.providerId)?.models[ref.modelId]?.limit?.output || undefined;
}

export async function resolveModel(ref: ModelRef): Promise<LanguageModel> {
  const endpoint = endpointProviders().find((e) => e.id === ref.providerId);
  if (endpoint) {
    return createOpenAICompatible({
      name: endpoint.id,
      baseURL: endpoint.baseURL,
      apiKey: await getKey(endpoint.id),
      includeUsage: true,
    }).languageModel(ref.modelId);
  }

  const p = getProvider(ref.providerId);
  if (!p?.npm) throw new HarnessError('config', `Unknown provider “${ref.providerId}”.`);
  const apiKey = await apiKeyFor(p.id, p.env);
  if (!apiKey) throw new HarnessError('config', `Add your ${p.name} API key in Settings to use it.`);
  const baseURL = p.api || undefined;
  const id = ref.modelId;

  switch (p.npm) {
    case '@ai-sdk/anthropic':
      return createAnthropic({ apiKey, baseURL }).languageModel(id);
    case '@ai-sdk/openai': {
      const openai = createOpenAI({ apiKey, baseURL });
      // OpenAI itself gets the Responses API; look-alike services usually only
      // implement Chat Completions.
      return p.id === 'openai' ? openai.languageModel(id) : openai.chat(id);
    }
    case '@ai-sdk/google':
      return createGoogle({ apiKey, baseURL }).languageModel(id);
    case '@ai-sdk/groq':
      return createGroq({ apiKey, baseURL }).languageModel(id);
    case '@ai-sdk/mistral':
      return createMistral({ apiKey, baseURL }).languageModel(id);
    case '@ai-sdk/xai':
      return createXai({ apiKey, baseURL }).languageModel(id);
    case '@openrouter/ai-sdk-provider':
      return createOpenRouter({ apiKey, baseURL }).languageModel(id);
    case '@ai-sdk/openai-compatible':
      return createOpenAICompatible({ name: p.id, baseURL: p.api!, apiKey, includeUsage: true }).languageModel(id);
    default:
      throw new HarnessError('config', `${p.name} isn't supported yet.`);
  }
}
