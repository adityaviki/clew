import { ipcMain, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { randomUUID } from 'node:crypto';
import { IPC, type AiSettings, type AnswerPrompt, type CustomProviderInput, type ModelRef, type ProviderInfo } from '../shared/ai';
import { refreshCatalog } from './catalog';
import { HarnessError } from './ai/errors';
import { describeSelection, listModels, listProviders } from './ai/providers';
import { cancelAnswer, streamAnswer, testModel } from './ai/stream';
import { clearKey, setKey } from './secrets';
import { getSettings, updateSettings } from './settings';

type AnyEvent = IpcMainEvent | IpcMainInvokeEvent;

/** Only our own page may call these: the dev server in development, the bundled file in production. */
function trusted(event: AnyEvent): boolean {
  const url = event.senderFrame?.url ?? '';
  const dev = process.env.ELECTRON_RENDERER_URL;
  if (dev && url.startsWith(dev)) return true;
  return url.startsWith('file://');
}

function handle<A extends unknown[], R>(channel: string, fn: (...args: A) => R | Promise<R>) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!trusted(event)) throw new Error('untrusted sender');
    return fn(...(args as A));
  });
}

const str = (v: unknown, max = 2000): string => {
  if (typeof v !== 'string' || v.length > max) throw new Error('invalid argument');
  return v;
};

function settingsView(): AiSettings {
  return { selected: getSettings().selected };
}

function validRef(v: unknown): ModelRef {
  const r = v as ModelRef;
  return { providerId: str(r?.providerId, 200), modelId: str(r?.modelId, 300) };
}

function validPrompt(v: unknown): AnswerPrompt {
  const p = v as AnswerPrompt;
  if (!p || !Array.isArray(p.messages)) throw new Error('invalid prompt');
  return {
    instructions: str(p.instructions, 50_000),
    messages: p.messages.map((m) => {
      if (m.role !== 'user' && m.role !== 'assistant') throw new Error('invalid role');
      return { role: m.role, content: str(m.content, 2_000_000) };
    }),
    maxOutputTokens: typeof p.maxOutputTokens === 'number' ? p.maxOutputTokens : undefined,
  };
}

export function registerIpc() {
  handle(IPC.listProviders, () => listProviders());
  handle(IPC.refreshCatalog, async () => {
    await refreshCatalog(true);
    return listProviders();
  });
  handle(IPC.getSettings, () => settingsView());

  handle(IPC.select, (ref: unknown) => {
    updateSettings({ selected: ref === null ? null : describeSelection(validRef(ref)) });
    return settingsView();
  });

  handle(IPC.saveKey, async (providerId: unknown, apiKey: unknown) => {
    const key = str(apiKey, 4000).trim();
    if (!key) throw new HarnessError('config', 'The key is empty.');
    await setKey(str(providerId, 200), key);
  });
  handle(IPC.clearKey, (providerId: unknown) => clearKey(str(providerId, 200)));

  handle(IPC.addCustom, async (input: unknown): Promise<ProviderInfo> => {
    const { name, baseURL, apiKey } = (input ?? {}) as CustomProviderInput;
    const url = new URL(str(baseURL, 500).trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Use an http(s) URL.');
    const id = `custom-${randomUUID().slice(0, 8)}`;
    const entry = { id, name: str(name, 80).trim() || url.host, baseURL: url.toString().replace(/\/+$/, ''), kind: 'custom' as const };
    updateSettings({ custom: [...getSettings().custom, entry] });
    if (apiKey?.trim()) await setKey(id, str(apiKey, 4000).trim());
    return { id, name: entry.name, kind: 'custom', baseURL: entry.baseURL, needsKey: false, hasKey: Boolean(apiKey?.trim()) };
  });

  handle(IPC.removeCustom, (providerId: unknown) => {
    const id = str(providerId, 200);
    const s = getSettings();
    updateSettings({
      custom: s.custom.filter((c) => c.id !== id),
      selected: s.selected?.providerId === id ? null : s.selected,
    });
    clearKey(id);
  });

  handle(IPC.listModels, (providerId: unknown) => listModels(str(providerId, 200)));
  handle(IPC.test, (ref: unknown) => testModel(validRef(ref)));

  ipcMain.on(IPC.stream, (event, requestId: unknown, ref: unknown, prompt: unknown) => {
    if (!trusted(event)) return;
    const id = str(requestId, 100);
    try {
      void streamAnswer(event.sender, id, validRef(ref), validPrompt(prompt));
    } catch (err) {
      event.sender.send(IPC.event, id, { type: 'error', error: { kind: 'unknown', message: String(err) } });
    }
  });
  ipcMain.on(IPC.cancel, (event, requestId: unknown) => {
    if (trusted(event)) cancelAnswer(str(requestId, 100));
  });

  ipcMain.on(IPC.openExternal, (event, url: unknown) => {
    if (!trusted(event)) return;
    try {
      const u = new URL(str(url, 2000));
      if (u.protocol === 'https:') void shell.openExternal(u.toString());
    } catch {
      // ignore malformed URLs
    }
  });
}
