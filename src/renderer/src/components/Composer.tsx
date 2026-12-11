import { useLayoutEffect, useRef, useState } from 'react';
import { IconArrowUp, IconBranch, IconStop } from './icons';

interface Props {
  busy: boolean;
  onStop: () => void;
  onAsk: (text: string) => void;
  onBranch: (text: string) => void;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl';

export function Composer({ busy, onStop, onAsk, onBranch }: Props) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  const submit = (asBranch: boolean) => {
    const q = text.trim();
    if (!q || busy) return;
    (asBranch ? onBranch : onAsk)(q);
    setText('');
  };

  return (
    <div className="composer">
      <div className="composer-box">
        <textarea
          ref={ref}
          rows={1}
          value={text}
          placeholder="Ask a follow-up in this thread…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit(e.metaKey || e.ctrlKey);
            }
            if (e.key === 'Escape') {
              if (busy) onStop();
              else ref.current?.blur();
            }
          }}
        />
        <button
          className="icon-btn"
          title={`Ask as a new branch (${MOD}+Enter)`}
          disabled={!text.trim() || busy}
          onClick={() => submit(true)}
        >
          <IconBranch size={16} />
        </button>
        {busy ? (
          <button className="send-btn is-stop" title="Stop the answer (Esc)" onClick={onStop}>
            <IconStop size={14} />
          </button>
        ) : (
          <button className="send-btn" title="Ask in this thread (Enter)" disabled={!text.trim()} onClick={() => submit(false)}>
            <IconArrowUp size={16} />
          </button>
        )}
      </div>
      <div className="composer-hint">
        <span>
          <kbd>Enter</kbd> follow up here
        </span>
        <span>
          <kbd>{MOD}</kbd>+<kbd>Enter</kbd> new branch
        </span>
        <span className="composer-hint-sel">or select text above to dig into it</span>
      </div>
    </div>
  );
}
