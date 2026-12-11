import type { Session, ThreadNode } from '../types';

/** Root → … → id. */
export function ancestry(session: Session, id: string): string[] {
  const chain: string[] = [];
  let cur: ThreadNode | undefined = session.nodes[id];
  while (cur) {
    chain.unshift(cur.id);
    cur = cur.parentId ? session.nodes[cur.parentId] : undefined;
  }
  return chain;
}

export function descendants(session: Session, id: string): string[] {
  const out: string[] = [];
  const stack = [...(session.nodes[id]?.childIds ?? [])];
  while (stack.length) {
    const next = stack.pop()!;
    out.push(next);
    stack.push(...(session.nodes[next]?.childIds ?? []));
  }
  return out;
}

export function depthOf(session: Session, id: string): number {
  return ancestry(session, id).length - 1;
}

export function sessionStats(session: Session) {
  const all = Object.values(session.nodes);
  return { total: all.length, understood: all.filter((n) => n.status === 'understood').length };
}

export function isStreaming(node: ThreadNode): boolean {
  return node.messages.some((m) => m.streaming);
}

/**
 * Each depth gets its own colour so a highlight, its pane and its connector read as one thing.
 * The actual colours are CSS variables (--d0…--d5) so they can change with the theme.
 */
export function depthColor(depth: number): string {
  return depth <= 0 ? 'var(--d0)' : `var(--d${((depth - 1) % 5) + 1})`;
}

export function titleFromQuote(quote: string): string {
  const t = quote.trim();
  const cap = t.charAt(0).toUpperCase() + t.slice(1);
  return cap.length > 44 ? `${cap.slice(0, 42).trimEnd()}…` : cap;
}

export function titleFromQuestion(question: string): string {
  const t = question.trim().replace(/\s+/g, ' ');
  return t.length > 52 ? `${t.slice(0, 50).trimEnd()}…` : t;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function cls(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}
