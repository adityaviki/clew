import { streamText } from 'ai';
import type { WebContents } from 'electron';
import { IPC, type AnswerEvent, type AnswerPrompt, type ModelRef, type TestResult } from '../../shared/ai';
import { toAiError } from './errors';
import { outputLimit, resolveModel } from './providers';

const DEFAULT_MAX_OUTPUT = 16_000;
const active = new Map<string, AbortController>();

async function run(ref: ModelRef, prompt: AnswerPrompt, signal: AbortSignal) {
  const limit = outputLimit(ref);
  const wanted = prompt.maxOutputTokens ?? DEFAULT_MAX_OUTPUT;
  return streamText({
    model: await resolveModel(ref),
    instructions: prompt.instructions,
    messages: prompt.messages,
    maxOutputTokens: limit ? Math.min(wanted, limit) : wanted,
    abortSignal: signal,
    maxRetries: 2,
    telemetry: { isEnabled: false },
    // Errors arrive as stream parts and are reported to the UI; don't also log them.
    onError: () => {},
  });
}

/** Stream one answer to the renderer as ai:event messages tagged with requestId. */
export async function streamAnswer(wc: WebContents, requestId: string, ref: ModelRef, prompt: AnswerPrompt) {
  const controller = new AbortController();
  active.set(requestId, controller);
  const send = (event: AnswerEvent) => {
    if (!wc.isDestroyed()) wc.send(IPC.event, requestId, event);
  };
  const stopOnClose = () => controller.abort();
  wc.once('destroyed', stopOnClose);

  try {
    const result = await run(ref, prompt, controller.signal);
    let finishReason: string | undefined;
    let usage: { inputTokens?: number; outputTokens?: number } | undefined;
    for await (const part of result.stream) {
      if (part.type === 'text-delta') {
        if (part.text) send({ type: 'text', text: part.text });
      } else if (part.type === 'error') {
        throw part.error;
      } else if (part.type === 'abort') {
        send({ type: 'error', error: toAiError(null, true) });
        return;
      } else if (part.type === 'finish') {
        finishReason = part.finishReason;
        usage = { inputTokens: part.totalUsage.inputTokens, outputTokens: part.totalUsage.outputTokens };
      }
    }
    send({ type: 'done', finishReason, usage });
  } catch (err) {
    send({ type: 'error', error: toAiError(err, controller.signal.aborted) });
  } finally {
    active.delete(requestId);
    if (!wc.isDestroyed()) wc.off('destroyed', stopOnClose);
  }
}

export function cancelAnswer(requestId: string) {
  active.get(requestId)?.abort();
}

/** A tiny real request, to check the key and model work. */
export async function testModel(ref: ModelRef): Promise<TestResult> {
  const started = Date.now();
  const signal = AbortSignal.timeout(30_000);
  try {
    const result = await run(
      ref,
      {
        instructions: 'You are a connectivity check. Reply with a short greeting.',
        messages: [{ role: 'user', content: 'Say hello in five words or fewer.' }],
        maxOutputTokens: 1024,
      },
      signal,
    );
    let sample = '';
    for await (const part of result.stream) {
      if (part.type === 'text-delta') sample += part.text;
      else if (part.type === 'error') throw part.error;
    }
    const plain = sample.replace(/[*_`#>]+/g, '').replace(/\s+/g, ' ').trim();
    return { ok: true, ms: Date.now() - started, sample: plain.length > 100 ? `${plain.slice(0, 100)}…` : plain };
  } catch (err) {
    const error = toAiError(err);
    if (signal.aborted) return { ok: false, error: { kind: 'network', message: 'No response within 30 seconds.' } };
    return { ok: false, error };
  }
}
