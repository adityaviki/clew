import { APICallError, LoadAPIKeyError, NoSuchModelError, RetryError, StreamProviderError } from 'ai';
import type { AiError, AiErrorKind } from '../../shared/ai';

/** A config problem we detect ourselves (no key, unknown provider…). */
export class HarnessError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
  ) {
    super(message);
  }
}

const QUOTA = /quota|insufficient|billing|credit|balance|payment|exceeded your current/i;
const CONTEXT = /context|too long|too many tokens|maximum.*tokens|prompt is too long|token limit/i;
const NETWORK_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

/** Pull a readable message out of a provider's JSON error body. */
function bodyMessage(body: string | undefined): string | undefined {
  if (!body) return undefined;
  try {
    const json = JSON.parse(body) as { error?: { message?: string } | string; message?: string; detail?: string };
    if (typeof json.error === 'string') return json.error;
    return json.error?.message ?? json.message ?? json.detail;
  } catch {
    return body.length < 300 ? body : undefined;
  }
}

function fromStatus(status: number | undefined, text: string): AiErrorKind {
  if (status === 401 || status === 403) return 'auth';
  if (status === 402) return 'quota';
  if (status === 429) return QUOTA.test(text) ? 'quota' : 'rate-limit';
  if (status === 404) return 'model';
  if ((status === 400 || status === 413 || status === 422) && CONTEXT.test(text)) return 'context';
  if (status !== undefined && QUOTA.test(text) && status < 500) return 'quota';
  return 'unknown';
}

function causeCode(err: unknown): string | undefined {
  let e: unknown = err;
  for (let i = 0; i < 4 && e && typeof e === 'object'; i++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string') return code;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}

export function toAiError(err: unknown, aborted = false): AiError {
  if (aborted || (err instanceof Error && err.name === 'AbortError')) {
    return { kind: 'aborted', message: 'Stopped.' };
  }
  if (err instanceof HarnessError) return { kind: err.kind, message: err.message };
  if (RetryError.isInstance(err)) return toAiError(err.lastError);

  if (APICallError.isInstance(err)) {
    const detail = bodyMessage(err.responseBody) ?? err.message;
    const kind = fromStatus(err.statusCode, `${detail} ${err.responseBody ?? ''}`);
    if (err.statusCode === undefined && NETWORK_CODES.has(causeCode(err) ?? '')) {
      return { kind: 'network', message: `Couldn't reach ${new URL(err.url).host}.`, retryable: true };
    }
    return { kind, message: detail, status: err.statusCode, retryable: err.isRetryable || kind === 'rate-limit' };
  }
  if (StreamProviderError.isInstance(err)) {
    const kind = fromStatus(err.statusCode, `${err.message} ${err.code ?? ''} ${err.type ?? ''}`);
    return { kind, message: err.message, status: err.statusCode, retryable: err.isRetryable };
  }
  if (LoadAPIKeyError.isInstance(err)) return { kind: 'config', message: 'No API key is set for this provider.' };
  if (NoSuchModelError.isInstance(err)) return { kind: 'model', message: err.message };

  const code = causeCode(err);
  if (code && NETWORK_CODES.has(code)) return { kind: 'network', message: `Network error (${code}).`, retryable: true };
  if (err instanceof TypeError && /fetch failed/i.test(err.message)) {
    return { kind: 'network', message: 'Could not connect to the provider.', retryable: true };
  }
  if (err instanceof DOMException && err.name === 'TimeoutError') {
    return { kind: 'network', message: 'The request timed out.', retryable: true };
  }
  return { kind: 'unknown', message: err instanceof Error ? err.message : String(err) };
}
