/**
 * The app's own AI contract, shared by the UI (renderer), the preload bridge
 * and the Electron main process. Nothing outside src/main imports the AI SDK:
 * everything else speaks these types.
 */

export interface ModelRef {
  providerId: string;
  modelId: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** A fully built prompt for one answer. The UI builds it from the question tree. */
export interface AnswerPrompt {
  instructions: string;
  messages: ChatMessage[];
  maxOutputTokens?: number;
}

export type AiErrorKind =
  | 'auth' // key missing, invalid or not allowed
  | 'quota' // out of credits / billing
  | 'rate-limit'
  | 'model' // model not found or not available to this key
  | 'context' // prompt too long for the model
  | 'network' // could not reach the provider
  | 'config' // provider not set up
  | 'refused' // the model declined
  | 'aborted'
  | 'unknown';

export interface AiError {
  kind: AiErrorKind;
  message: string;
  status?: number;
  retryable?: boolean;
}

export type AnswerEvent =
  | { type: 'text'; text: string }
  | { type: 'done'; finishReason?: string; usage?: { inputTokens?: number; outputTokens?: number } }
  | { type: 'error'; error: AiError };

export interface CatalogModel {
  id: string;
  name: string;
  contextLimit?: number;
  outputLimit?: number;
  /** USD per 1M tokens. */
  costIn?: number;
  costOut?: number;
  reasoning?: boolean;
  releaseDate?: string;
  status?: 'beta' | 'deprecated';
}

export type ProviderKind = 'demo' | 'catalog' | 'local' | 'custom';

export interface ProviderInfo {
  id: string;
  name: string;
  kind: ProviderKind;
  popular?: boolean;
  baseURL?: string;
  docUrl?: string;
  keyUrl?: string;
  needsKey: boolean;
  hasKey: boolean;
  /** e.g. "••••3f9a" or "from $OPENAI_API_KEY" — never the key itself. */
  keyHint?: string;
  /** Number of catalog models; undefined for servers that list their own (local / custom). */
  modelCount?: number;
}

export interface ModelList {
  models: CatalogModel[];
  /** Set when a local or custom server couldn't be reached. */
  error?: AiError;
}

export interface ProviderList {
  providers: ProviderInfo[];
  catalogSource: 'live' | 'cache' | 'snapshot';
  catalogUpdatedAt?: number;
  /** False when the OS keyring isn't available and keys are only obfuscated on disk. */
  keyStorageSecure: boolean;
}

export interface SelectedModel extends ModelRef {
  providerName: string;
  modelName: string;
  contextLimit?: number;
}

export interface AiSettings {
  /** null means the built-in demo answers. */
  selected: SelectedModel | null;
}

export interface CustomProviderInput {
  name: string;
  baseURL: string;
  apiKey?: string;
}

export type TestResult = { ok: true; ms: number; sample: string } | { ok: false; error: AiError };

/** What the preload script exposes as window.harness (desktop app only). */
export interface HarnessBridge {
  platform: string;
  ai: {
    listProviders(): Promise<ProviderList>;
    getSettings(): Promise<AiSettings>;
    select(ref: ModelRef | null): Promise<AiSettings>;
    saveKey(providerId: string, apiKey: string): Promise<void>;
    clearKey(providerId: string): Promise<void>;
    addCustomProvider(input: CustomProviderInput): Promise<ProviderInfo>;
    removeCustomProvider(providerId: string): Promise<void>;
    listModels(providerId: string): Promise<ModelList>;
    refreshCatalog(): Promise<ProviderList>;
    test(ref: ModelRef): Promise<TestResult>;
    stream(requestId: string, ref: ModelRef, prompt: AnswerPrompt): void;
    cancel(requestId: string): void;
    onEvent(listener: (requestId: string, event: AnswerEvent) => void): () => void;
  };
  openExternal(url: string): void;
}

export const IPC = {
  listProviders: 'ai:list-providers',
  getSettings: 'ai:get-settings',
  select: 'ai:select',
  saveKey: 'ai:save-key',
  clearKey: 'ai:clear-key',
  addCustom: 'ai:add-custom',
  removeCustom: 'ai:remove-custom',
  listModels: 'ai:list-models',
  refreshCatalog: 'ai:refresh-catalog',
  test: 'ai:test',
  stream: 'ai:stream',
  cancel: 'ai:cancel',
  event: 'ai:event',
  openExternal: 'app:open-external',
} as const;
