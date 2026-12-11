import { memo, type CSSProperties, type ReactNode } from 'react';
import { cls } from './tree';

/**
 * Minimal markdown (paragraphs, lists, headings, **bold**, *italic*, `code`,
 * links, fenced code blocks) that can also wrap anchored phrases — the text a branch was asked about —
 * in clickable highlights, even when a phrase crosses formatting.
 */

export interface AnchorSpec {
  childId: string;
  quote: string;
  color: string;
  title: string;
  understood: boolean;
  active: boolean;
}

type Block = { type: 'p' | 'h' | 'ul' | 'ol' | 'code'; items: string[] };
type Tok = { text: string; b?: boolean; i?: boolean; code?: boolean; href?: string };

const UL = /^\s*[-*+] +/;
const OL = /^\s*\d+[.)] +/;
const HEADING = /^#{1,6} +/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const FENCE = /^\s*```/;

/** Paragraphs, lists and headings, also when a model skips the blank line before a list. */
function parseText(src: string, blocks: Block[]) {
  for (const chunk of src.split(/\n{2,}/)) {
    let cur = null as Block | null;
    for (const line of chunk.split('\n')) {
      if (!line.trim() || RULE.test(line)) {
        cur = null;
      } else if (HEADING.test(line)) {
        blocks.push({ type: 'h', items: [line.replace(HEADING, '')] });
        cur = null;
      } else if (UL.test(line) || OL.test(line)) {
        const type = UL.test(line) ? 'ul' : 'ol';
        const item = line.replace(type === 'ul' ? UL : OL, '');
        if (cur?.type === type) cur.items.push(item);
        else blocks.push((cur = { type, items: [item] }));
      } else if ((cur?.type === 'ul' || cur?.type === 'ol') && /^\s+\S/.test(line)) {
        cur.items[cur.items.length - 1] += ` ${line.trim()}`; // wrapped list item
      } else if (cur?.type === 'p') {
        cur.items[0] += ` ${line.trim()}`;
      } else {
        blocks.push((cur = { type: 'p', items: [line.trim()] }));
      }
    }
  }
}

function parseBlocks(src: string): Block[] {
  const blocks: Block[] = [];
  let text: string[] = [];
  let code: string[] | null = null;
  for (const line of src.split('\n')) {
    if (FENCE.test(line)) {
      if (code) {
        blocks.push({ type: 'code', items: [code.join('\n')] });
        code = null;
      } else {
        parseText(text.join('\n'), blocks);
        text = [];
        code = [];
      }
    } else (code ?? text).push(line);
  }
  if (code) blocks.push({ type: 'code', items: [code.join('\n')] }); // still streaming
  parseText(text.join('\n'), blocks);
  return blocks;
}

function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    if (m[1] != null) out.push({ text: m[1], b: true });
    else if (m[2] != null) out.push({ text: m[2], i: true });
    else if (m[3] != null) out.push({ text: m[3], code: true });
    else out.push({ text: m[4], href: m[5] });
    last = re.lastIndex;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

function styled(t: Tok, text: string, key: string): ReactNode {
  if (t.href)
    return (
      <a key={key} href={t.href} target="_blank" rel="noreferrer noopener">
        {text}
      </a>
    );
  if (t.code) return <code key={key}>{text}</code>;
  if (t.b) return <strong key={key}>{text}</strong>;
  if (t.i) return <em key={key}>{text}</em>;
  return <span key={key}>{text}</span>;
}

type Range = { start: number; end: number; a: AnchorSpec };

function renderInline(
  text: string,
  anchors: AnchorSpec[],
  placed: Set<string>,
  keyBase: string,
  onAnchorClick?: (childId: string) => void,
): ReactNode[] {
  const toks = tokenize(text);
  const plain = toks.map((t) => t.text).join('');
  const lower = plain.toLowerCase();

  // Find each anchor's first non-overlapping occurrence in this block.
  const ranges: Range[] = [];
  for (const a of anchors) {
    if (placed.has(a.childId) || !a.quote) continue;
    const q = a.quote.toLowerCase();
    let idx = plain.indexOf(a.quote);
    if (idx < 0) idx = lower.indexOf(q);
    while (idx >= 0 && ranges.some((r) => idx < r.end && idx + q.length > r.start)) idx = lower.indexOf(q, idx + 1);
    if (idx < 0) continue;
    ranges.push({ start: idx, end: idx + q.length, a });
    placed.add(a.childId);
  }
  if (!ranges.length) return toks.map((t, i) => styled(t, t.text, `${keyBase}-${i}`));
  ranges.sort((x, y) => x.start - y.start);

  // Split tokens at range boundaries.
  const pieces: { tok: Tok; text: string; r: number }[] = [];
  let pos = 0;
  for (const t of toks) {
    const end = pos + t.text.length;
    let cur = pos;
    while (cur < end) {
      const r = ranges.findIndex((x) => cur >= x.start && cur < x.end);
      let next = end;
      if (r >= 0) next = Math.min(end, ranges[r].end);
      else for (const x of ranges) if (x.start > cur) next = Math.min(next, x.start);
      pieces.push({ tok: t, text: plain.slice(cur, next), r });
      cur = next;
    }
    pos = end;
  }

  const out: ReactNode[] = [];
  for (let i = 0; i < pieces.length; ) {
    const p = pieces[i];
    if (p.r < 0) {
      out.push(styled(p.tok, p.text, `${keyBase}-${i}`));
      i++;
      continue;
    }
    const group: ReactNode[] = [];
    const r = p.r;
    const a = ranges[r].a;
    let j = i;
    while (j < pieces.length && pieces[j].r === r) {
      group.push(styled(pieces[j].tok, pieces[j].text, `${keyBase}-${j}`));
      j++;
    }
    out.push(
      <mark
        key={`${keyBase}-a${i}`}
        className={cls('anchor', a.active && 'is-active', a.understood && 'is-understood')}
        style={{ '--c': a.color } as CSSProperties}
        data-anchor-node={a.childId}
        title={`${a.title} — ${a.understood ? 'understood' : 'exploring'} · click to open`}
        onClick={(e) => {
          if (!window.getSelection()?.isCollapsed) return; // was a drag-select, not a click
          e.stopPropagation();
          onAnchorClick?.(a.childId);
        }}
      >
        {group}
      </mark>,
    );
    i = j;
  }
  return out;
}

interface RichTextProps {
  content: string;
  anchors?: AnchorSpec[];
  onAnchorClick?: (childId: string) => void;
}

export const RichText = memo(function RichText({ content, anchors = [], onAnchorClick }: RichTextProps) {
  const placed = new Set<string>();
  const blocks = parseBlocks(content);
  const unit = (text: string, key: string) => renderInline(text, anchors, placed, key, onAnchorClick);
  return (
    <div className="rt">
      {blocks.map((b, bi) => {
        const key = `b${bi}`;
        if (b.type === 'p') return <p key={key}>{unit(b.items[0], key)}</p>;
        if (b.type === 'h') return <h4 key={key}>{unit(b.items[0], key)}</h4>;
        if (b.type === 'code')
          return (
            <pre key={key} className="rt-code">
              <code>{b.items[0]}</code>
            </pre>
          );
        const items = b.items.map((it, ii) => <li key={`${key}-${ii}`}>{unit(it, `${key}-${ii}`)}</li>);
        return b.type === 'ul' ? <ul key={key}>{items}</ul> : <ol key={key}>{items}</ol>;
      })}
    </div>
  );
}, sameProps);

function sameProps(a: RichTextProps, b: RichTextProps) {
  return (
    a.content === b.content &&
    a.onAnchorClick === b.onAnchorClick &&
    JSON.stringify(a.anchors ?? []) === JSON.stringify(b.anchors ?? [])
  );
}
