import { app, safeStorage } from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * API keys, encrypted with Electron's safeStorage (macOS Keychain, Windows
 * DPAPI, libsecret/kwallet on Linux). Keys never leave the main process: the
 * renderer only learns whether one is set and its last four characters.
 */

interface Entry {
  /** 'enc': safeStorage ciphertext. 'plain': no encryption was available at all. */
  mode: 'enc' | 'plain';
  data: string;
  /** e.g. "••••3f9a", shown in settings without decrypting. */
  hint: string;
}

interface SecretsFile {
  version: 1;
  keys: Record<string, Entry>;
}

const file = () => join(app.getPath('userData'), 'secrets.json');
let cache: SecretsFile | null = null;

function load(): SecretsFile {
  if (cache) return cache;
  try {
    if (existsSync(file())) cache = JSON.parse(readFileSync(file(), 'utf8')) as SecretsFile;
  } catch {
    // unreadable file: start over rather than crash
  }
  cache ??= { version: 1, keys: {} };
  return cache;
}

function save(data: SecretsFile) {
  cache = data;
  writeFileSync(file(), JSON.stringify(data), { mode: 0o600 });
}

/** True when keys are protected by the OS keyring, not just obfuscated on disk. */
export async function isStorageSecure(): Promise<boolean> {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) return false;
  if (process.platform === 'linux') return safeStorage.getSelectedStorageBackend() !== 'basic_text';
  return true;
}

export function keyHint(apiKey: string): string {
  return apiKey.length > 8 ? `••••${apiKey.slice(-4)}` : '••••';
}

async function encrypt(apiKey: string): Promise<Entry> {
  const hint = keyHint(apiKey);
  if (await safeStorage.isAsyncEncryptionAvailable()) {
    return { mode: 'enc', data: (await safeStorage.encryptStringAsync(apiKey)).toString('base64'), hint };
  }
  return { mode: 'plain', data: Buffer.from(apiKey, 'utf8').toString('base64'), hint };
}

export async function setKey(providerId: string, apiKey: string) {
  const entry = await encrypt(apiKey);
  const data = load();
  save({ ...data, keys: { ...data.keys, [providerId]: entry } });
}

export function clearKey(providerId: string) {
  const data = load();
  if (!data.keys[providerId]) return;
  const { [providerId]: _removed, ...keys } = data.keys;
  save({ ...data, keys });
}

export function savedKeyHint(providerId: string): string | undefined {
  return load().keys[providerId]?.hint;
}

export async function getKey(providerId: string): Promise<string | undefined> {
  const entry = load().keys[providerId];
  if (!entry) return undefined;
  const buf = Buffer.from(entry.data, 'base64');
  if (entry.mode === 'plain') return buf.toString('utf8');
  try {
    const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(buf);
    if (shouldReEncrypt) await setKey(providerId, result);
    return result;
  } catch {
    return undefined; // keyring changed or locked
  }
}
