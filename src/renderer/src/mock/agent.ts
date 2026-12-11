import type { QuickAction } from '../types';
import { findEntry } from './knowledge';

export interface AnswerRequest {
  kind: 'root' | 'branch' | 'followup';
  question: string;
  /** Text the learner selected, for branches made from a selection. */
  quote?: string;
  action?: QuickAction;
  /** Titles from the root down to the thread being answered (or its parent, for branches). */
  context: string[];
}

/**
 * Demo provider: canned answers from a small knowledge base, streamed like a model.
 * Used in the browser build and in the desktop app until a real provider is chosen.
 */
export async function* streamAnswer(req: AnswerRequest): AsyncGenerator<string> {
  const text = composeAnswer(req);
  await sleep(450 + Math.random() * 400);
  const tokens = text.match(/\s+|\S+/g) ?? [];
  for (let i = 0; i < tokens.length; i += 6) {
    yield tokens.slice(i, i + 6).join('');
    await sleep(22);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const LEAD: Partial<Record<QuickAction, string>> = {
  example: "Let's make it concrete.\n\n",
  why: "Here's why it matters — and what goes wrong without it.\n\n",
  simpler: 'In plain terms first, then a little more detail.\n\n',
};

function composeAnswer(req: AnswerRequest): string {
  const here = req.context[req.context.length - 1] ?? 'this topic';

  if (req.kind === 'branch') {
    const entry = findEntry(req.quote ?? req.question);
    if (entry) return (LEAD[req.action ?? 'explain'] ?? '') + entry.body;
    return branchFallback(clean(req.quote ?? req.question), here);
  }

  if (req.kind === 'followup') {
    const entry = findEntry(req.question, here);
    if (entry) return entry.body;
    return followUpFallback(clean(req.question), here);
  }

  const entry = findEntry(req.question);
  return entry ? entry.body : rootFallback(clean(req.question));
}

const clean = (s: string) => s.replace(/[*`]/g, '').trim();

function branchFallback(subject: string, parent: string): string {
  return `**${subject}** is worth unpacking on its own. *(Mock answer — nothing in the demo knowledge base matched, so this is placeholder text. A real agent would answer here, using the parent thread “${parent}” as context.)*

A good explanation of it would usually cover:

- **What it is** — a one-sentence definition in plain language.
- **How it works** — the mechanism, step by step.
- **Why it matters here** — how it connects back to the thread it came from.

You can keep going: select a phrase in this answer to branch again, or mark this thread as understood when it has clicked.`;
}

function followUpFallback(question: string, thread: string): string {
  return `Good follow-up. *(Mock answer — a real agent would respond to “${question}” here, with the whole “${thread}” thread as context.)*

Follow-ups like this stay **inside the current thread**, because they continue the same line of thought. When you want to dig into one specific term instead, select it and ask — that opens a **separate branch** beside this one, so this thread stays short and readable.`;
}

function rootFallback(question: string): string {
  return `Here's an overview to start from. *(Mock answer for “${question}” — connect a real agent later.)*

Most topics break down into a few **core concepts**, the **mechanisms** that connect them, and the **common misconceptions** people pick up along the way.

- **Fundamentals** — the vocabulary and the **mental model** you need first.
- **How it works** — the step-by-step process and the cause-and-effect between parts.
- **Real-world examples** — where you'd actually see this, and why it matters.
- **Edge cases** — where the simple picture breaks down.

Select any phrase above — *mental model* or *edge cases*, for example — and ask about it. Each question opens as its own branch, so this overview stays right where it is.`;
}
