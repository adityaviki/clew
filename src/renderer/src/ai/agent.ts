import type { AnswerEvent, AnswerPrompt, ModelRef } from '../../../shared/ai';
import type { Session } from '../types';
import { ancestry } from '../lib/tree';
import { streamAnswer as streamMock, type AnswerRequest } from '../mock/agent';
import { harness } from './bridge';
import { buildPrompt } from './prompt';
import { getAi } from './settings';

/**
 * The app's own answer interface. Everything that asks for an answer goes
 * through here; it picks the demo answers or the desktop bridge (AI SDK in the
 * main process) and always speaks AnswerEvents.
 */
export interface AnswerTarget {
  session: Session;
  nodeId: string;
  /** The (empty) assistant message to fill. */
  messageId: string;
}

const aborted: AnswerEvent = { type: 'error', error: { kind: 'aborted', message: 'Stopped.' } };

export async function* streamAnswer(target: AnswerTarget, signal: AbortSignal): AsyncGenerator<AnswerEvent> {
  const selected = getAi().selected;
  if (!harness || !selected) {
    yield* streamDemo(demoRequest(target), signal);
    return;
  }
  const prompt = buildPrompt(target.session, target.nodeId, target.messageId, selected.contextLimit);
  yield* streamDesktop({ providerId: selected.providerId, modelId: selected.modelId }, prompt, signal);
}

async function* streamDesktop(ref: ModelRef, prompt: AnswerPrompt, signal: AbortSignal): AsyncGenerator<AnswerEvent> {
  const bridge = harness!;
  if (signal.aborted) {
    yield aborted;
    return;
  }
  const requestId = crypto.randomUUID();
  const queue: AnswerEvent[] = [];
  let wake: (() => void) | null = null;
  let settled = false;

  const off = bridge.ai.onEvent((id, event) => {
    if (id !== requestId) return;
    queue.push(event);
    wake?.();
  });
  const cancel = () => bridge.ai.cancel(requestId);
  signal.addEventListener('abort', cancel);

  try {
    bridge.ai.stream(requestId, ref, prompt);
    while (true) {
      const event = queue.shift();
      if (!event) {
        await new Promise<void>((resolve) => (wake = resolve));
        wake = null;
        continue;
      }
      if (event.type !== 'text') settled = true;
      yield event;
      if (settled) return;
    }
  } finally {
    off();
    signal.removeEventListener('abort', cancel);
    if (!settled) cancel(); // the consumer stopped listening early
  }
}

async function* streamDemo(req: AnswerRequest, signal: AbortSignal): AsyncGenerator<AnswerEvent> {
  for await (const text of streamMock(req)) {
    if (signal.aborted) break;
    yield { type: 'text', text };
  }
  yield signal.aborted ? aborted : { type: 'done' };
}

/** The demo agent only needs the question, the quote and where we are. */
function demoRequest({ session, nodeId, messageId }: AnswerTarget): AnswerRequest {
  const node = session.nodes[nodeId];
  const i = node.messages.findIndex((m) => m.id === messageId);
  const question = node.messages[i - 1]?.content ?? '';
  const titles = (id: string) => ancestry(session, id).map((x) => session.nodes[x].title);
  if (i > 1) return { kind: 'followup', question, context: titles(nodeId) };
  if (!node.parentId) return { kind: 'root', question, context: [] };
  return { kind: 'branch', question, quote: node.anchor?.quote, action: node.anchor?.action, context: titles(node.parentId) };
}
