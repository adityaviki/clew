import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { QuickAction } from '../types';
import { actions, getState } from '../store';
import { depthColor } from '../lib/tree';
import { IconArrowUp, IconCornerUpLeft } from './icons';

interface Sel {
  text: string;
  sid: string;
  nodeId: string;
  messageId: string;
  paneIndex: number;
  range: Range;
}

const QUICK: { id: QuickAction; label: string; question: (q: string) => string }[] = [
  { id: 'explain', label: 'Explain', question: (q) => `What does “${q}” mean here?` },
  { id: 'example', label: 'Example', question: (q) => `Can you give me a concrete example of “${q}”?` },
  { id: 'why', label: 'Why it matters', question: (q) => `Why does “${q}” matter here?` },
  { id: 'simpler', label: 'Simpler', question: (q) => `Explain “${q}” more simply.` },
];

const WIDTH = 380;

const elementOf = (n: Node | null) => (n instanceof Element ? n : (n?.parentElement ?? null));

/** Strip stray punctuation and quotes from the ends of a selection. */
const tidy = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\s"'“”‘’([—–-]+|[\s"'“”‘’)\].,;:!?—–-]+$/g, '');

const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}'’-]/u.test(c);

/** Mouse selections often clip a letter or two; grow the range to whole words. */
function snapToWords(range: Range): Range {
  const r = range.cloneRange();
  if (r.startContainer.nodeType === Node.TEXT_NODE) {
    const t = r.startContainer.textContent ?? '';
    let i = r.startOffset;
    while (i > 0 && isWordChar(t[i - 1]) && isWordChar(t[i])) i--;
    r.setStart(r.startContainer, i);
  }
  if (r.endContainer.nodeType === Node.TEXT_NODE) {
    const t = r.endContainer.textContent ?? '';
    let i = r.endOffset;
    while (i < t.length && isWordChar(t[i]) && isWordChar(t[i - 1])) i++;
    r.setEnd(r.endContainer, i);
  }
  return r;
}

/**
 * Select any text in an answer → ask about it. The question opens as a new
 * branch anchored to that exact phrase.
 */
export function SelectionPopover() {
  const [sel, setSel] = useState<Sel | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean } | null>(null);
  const [custom, setCustom] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const read = () => {
      const s = window.getSelection();
      if (!s || s.isCollapsed || !s.rangeCount) return setSel(null);
      // Both ends must sit in the same answer's text (not chips, not across panes).
      const rtA = elementOf(s.anchorNode)?.closest('.rt');
      const rtB = elementOf(s.focusNode)?.closest('.rt');
      const msg = rtA?.closest<HTMLElement>('[data-message-id]');
      const pane = msg?.closest<HTMLElement>('.pane');
      if (!rtA || rtA !== rtB || !msg || msg.dataset.role !== 'assistant' || !pane || pane.matches('.is-collapsed'))
        return setSel(null);
      const sid = getState().activeSessionId;
      if (!sid) return setSel(null);
      const range = snapToWords(s.getRangeAt(0));
      const text = tidy(range.toString());
      if (text.length < 2 || text.length > 240) return setSel(null);
      if (range.toString() !== s.toString()) {
        s.removeAllRanges();
        s.addRange(range);
      }
      setCustom('');
      setSel({
        text,
        sid,
        nodeId: msg.dataset.nodeId!,
        messageId: msg.dataset.messageId!,
        paneIndex: Number(pane.dataset.paneIndex),
        range: range.cloneRange(),
      });
    };
    const onUp = (e: MouseEvent) => {
      if (boxRef.current?.contains(e.target as Node)) return;
      requestAnimationFrame(read);
    };
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setSel(null);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      if (e.shiftKey && e.key.startsWith('Arrow')) read();
    };
    document.addEventListener('mouseup', onUp);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keyup', onKeyUp);
    return () => {
      document.removeEventListener('mouseup', onUp);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Place above the selection (or below if there's no room) and follow it on scroll.
  useLayoutEffect(() => {
    if (!sel) return setPos(null);
    const place = () => {
      const r = sel.range.getBoundingClientRect();
      const h = boxRef.current?.offsetHeight ?? 120;
      const below = r.top - h - 12 < 8;
      setPos({
        top: below ? r.bottom + 10 : r.top - h - 10,
        left: Math.max(8, Math.min(window.innerWidth - WIDTH - 8, r.left + r.width / 2 - WIDTH / 2)),
        below,
      });
    };
    place();
    document.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [sel]);

  // Esc closes; typing while text is selected goes straight into the question box.
  useEffect(() => {
    if (!sel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSel(null);
        window.getSelection()?.removeAllRanges();
        return;
      }
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.length === 1) inputRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sel]);

  if (!sel) return null;

  const session = getState().sessions[sel.sid];
  const existing = session?.nodes[sel.nodeId]?.childIds
    .map((id) => session.nodes[id])
    .find((c) => c?.anchor?.messageId === sel.messageId && c.anchor.quote?.toLowerCase() === sel.text.toLowerCase());

  const ask = (action: QuickAction, question: string) => {
    actions.askBranch({ sid: sel.sid, parentId: sel.nodeId, messageId: sel.messageId, quote: sel.text, question, action });
    setSel(null);
    window.getSelection()?.removeAllRanges();
  };

  const short = sel.text.length > 60 ? `${sel.text.slice(0, 58)}…` : sel.text;

  return (
    <div
      ref={boxRef}
      className={`sel-popover${pos?.below ? ' is-below' : ''}`}
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: WIDTH, '--c': depthColor(sel.paneIndex + 1) } as CSSProperties}
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest('input')) e.preventDefault(); // keep the selection visible
      }}
    >
      <div className="sel-quote">
        <span className="sel-quote-mark" />“{short}”
      </div>
      {existing && (
        <button
          className="sel-existing"
          onClick={() => {
            actions.openChild(sel.sid, sel.paneIndex, existing.id);
            setSel(null);
            window.getSelection()?.removeAllRanges();
          }}
        >
          <IconCornerUpLeft size={13} style={{ transform: 'scaleX(-1)' }} /> You already asked about this — open “{existing.title}”
        </button>
      )}
      <form
        className="sel-ask"
        onSubmit={(e) => {
          e.preventDefault();
          const q = custom.trim();
          if (q) ask('custom', q);
        }}
      >
        <input
          ref={inputRef}
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="Ask anything about this…"
          aria-label="Ask about the selected text"
        />
        <button type="submit" disabled={!custom.trim()} title="Ask (Enter)">
          <IconArrowUp size={15} />
        </button>
      </form>
      <div className="sel-quick">
        {QUICK.map((q) => (
          <button key={q.id} onClick={() => ask(q.id, q.question(sel.text))}>
            {q.label}
          </button>
        ))}
      </div>
      <div className="sel-hint">Opens as a new branch beside this answer</div>
    </div>
  );
}
