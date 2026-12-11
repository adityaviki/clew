import type { AnswerPrompt, ChatMessage } from '../../../shared/ai';
import type { Session } from '../types';
import { ancestry } from '../lib/tree';

const TUTOR = `You are a patient, precise tutor inside a learning app. The learner explores a topic as a tree: they ask a question, then select phrases in your answers to open side questions, which appear beside the answer they came from. The conversation you see is the path from the topic's first question down to the current one.

How to answer:
- Answer the latest question directly, in the context of the path so far. Build on what earlier answers explained instead of repeating it.
- When the learner asks about a quoted phrase, explain what it means where it appeared, then go one step deeper.
- Start with the substance. Aim for 120–300 words unless the question clearly needs more.
- Use short paragraphs, and a list or a small concrete example when it helps.
- Put key terms in **bold** the first time you use them, so the learner can select them to dig further.
- Format with Markdown: paragraphs, **bold**, *italics*, \`inline code\`, flat bullet or numbered lists, #### headings and fenced code blocks. No tables, nested lists or HTML.
- If something is uncertain or debated, say so briefly.`;

const TRIMMED_NOTE = '\n\nEarlier parts of this exploration were left out to save space; the learner has seen them.';

/** Rough token estimate; good enough for budgeting. */
const tokens = (text: string) => Math.ceil(text.length / 3.5);

/** The sentence around a quote, so the model knows exactly where it came from. */
function sentenceAround(text: string, quote: string): string | undefined {
  const plain = text.replace(/\*\*|`|^#{1,4} /gm, '');
  const at = plain.toLowerCase().indexOf(quote.toLowerCase());
  if (at < 0) return undefined;
  const before = plain.slice(0, at);
  const start = Math.max(before.lastIndexOf('. '), before.lastIndexOf('? '), before.lastIndexOf('! '), before.lastIndexOf('\n')) + 1;
  const rest = plain.slice(at + quote.length);
  const endRel = rest.search(/[.?!](\s|$)|\n/);
  const end = endRel < 0 ? plain.length : at + quote.length + endRel + 1;
  const sentence = plain.slice(start, end).trim();
  return sentence.length > quote.length + 3 && sentence.length < 600 ? sentence : undefined;
}

function historyBudget(contextLimit?: number): number {
  if (!contextLimit) return 6000; // local models often run with small context windows
  return Math.max(2000, Math.min(Math.floor(contextLimit * 0.5), 60_000));
}

/**
 * The prompt for the answer `messageId` in `nodeId`: every earlier turn on the
 * path from the root, cut at the answer each branch grew from.
 */
export function buildPrompt(session: Session, nodeId: string, messageId: string, contextLimit?: number): AnswerPrompt {
  const chain = ancestry(session, nodeId);
  const turns: ChatMessage[] = [];

  chain.forEach((id, depth) => {
    const node = session.nodes[id];
    const child = session.nodes[chain[depth + 1]];
    const last = depth === chain.length - 1;
    const stopAt = last ? messageId : child?.anchor?.messageId;
    const stopIndex = node.messages.findIndex((m) => m.id === stopAt);
    // Up to and including the anchored answer; for the current node, everything before the target.
    const upto = stopIndex < 0 ? node.messages.length : last ? stopIndex : stopIndex + 1;

    node.messages.slice(0, upto).forEach((m, i) => {
      if (m.role === 'assistant') {
        if (m.content.trim()) turns.push({ role: 'assistant', content: m.content });
        else if (turns.at(-1)?.role === 'user') turns.pop(); // drop a question whose answer failed
        return;
      }
      let content = m.content;
      if (i === 0 && node.parentId) {
        const parent = session.nodes[node.parentId];
        const from = parent?.messages.find((x) => x.id === node.anchor?.messageId);
        const quote = node.anchor?.quote;
        if (quote) {
          const sentence = from ? sentenceAround(from.content, quote) : undefined;
          content = `About “${quote}” in your answer above${sentence ? ` (“${sentence}”)` : ''}:\n\n${m.content}`;
        } else {
          content = `A side question about your answer above:\n\n${m.content}`;
        }
      }
      turns.push({ role: 'user', content });
    });
  });

  // Keep the newest turns that fit; always keep the current question and the answer it builds on.
  const budget = historyBudget(contextLimit);
  let trimmed = false;
  while (turns.length > 3 && turns.reduce((n, t) => n + tokens(t.content), 0) > budget) {
    turns.splice(0, 2);
    trimmed = true;
  }
  while (turns[0]?.role === 'assistant') turns.shift();

  const path = chain.map((id) => session.nodes[id].title).join(' › ');
  return {
    instructions: `${TUTOR}\n\nCurrent path: ${path}.${trimmed ? TRIMMED_NOTE : ''}`,
    messages: turns,
  };
}
