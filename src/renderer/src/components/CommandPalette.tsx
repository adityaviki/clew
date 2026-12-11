import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { actions, getState, navOf, useStore } from '../store';
import { aiActions, useAi } from '../ai/settings';
import { harness } from '../ai/bridge';
import { uiActions, useUi } from '../ui';
import { cls, depthOf, depthColor, sessionStats } from '../lib/tree';
import { focusComposer } from '../lib/dom';
import { IconBook, IconCheck, IconCommand, StatusDot } from './icons';

interface Item {
  id: string;
  group: 'Questions' | 'Topics' | 'Commands';
  label: string;
  description?: string;
  detail?: string;
  keys?: string;
  icon: ReactNode;
  /** Extra text to match on (e.g. the full question). */
  hay?: string;
  /** Ask before running. */
  confirm?: string;
  run: () => void;
}

const MAX_ITEMS = 60;

/** Ctrl+K / Ctrl+P / Ctrl+Shift+P: jump to any question or topic, or run a command. */
export function CommandPalette() {
  const initial = useUi((s) => s.palette.query);
  const [query, setQuery] = useState(initial);
  const [index, setIndex] = useState(0);
  const [confirming, setConfirming] = useState<Item | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sessions = useStore((s) => s.sessions);
  const order = useStore((s) => s.sessionOrder);
  const activeId = useStore((s) => s.activeSessionId);
  const selected = useAi((s) => s.selected);
  const theme = useUi((s) => s.theme);

  const commandsOnly = query.startsWith('>');
  const terms = (commandsOnly ? query.slice(1) : query).trim().toLowerCase().split(/\s+/).filter(Boolean);

  const all = useMemo(() => {
    const s = getState();
    const sid = s.activeSessionId;
    const session = sid ? s.sessions[sid] : undefined;
    const nav = sid && session ? navOf(s, sid) : undefined;
    const streaming = session ? Object.values(session.nodes).some((n) => n.messages.some((m) => m.streaming)) : false;
    const check = (on: boolean) => (on ? <IconCheck size={14} /> : <span className="pal-icon-gap" />);
    const cmd = (id: string, label: string, run: () => void, extra: Partial<Item> = {}): Item => ({
      id: `cmd:${id}`,
      group: 'Commands',
      label,
      icon: <IconCommand size={14} />,
      run,
      ...extra,
    });

    const commands: (Item | false | null | undefined)[] = [
      cmd('new', 'Topic: New topic', () => actions.setActiveSession(null)),
      session && cmd('threads', 'View: Show threads side by side', () => actions.setView('panes')),
      session && cmd('map', 'View: Show topic map', () => actions.setView('map'), { keys: 'M' }),
      cmd('sidebar', 'View: Toggle sidebar', actions.toggleSidebar, { keys: 'Ctrl+B' }),
      nav && cmd('understood', 'Question: Toggle understood', () => actions.toggleUnderstood(sid!, nav.path[nav.focus]), { keys: 'U' }),
      nav && s.view === 'panes' && cmd('ask', 'Question: Ask a follow-up in this thread', () => setTimeout(() => focusComposer(nav.focus)), { keys: '/' }),
      nav && nav.focus > 0 && cmd('close', 'Question: Close this thread', () => actions.closePane(sid!, nav.focus), { keys: 'X' }),
      streaming && cmd('stop', 'Answers: Stop all answers', actions.stopAll),
      cmd('provider', 'AI: Choose provider and model…', aiActions.openSettings, { keys: 'Ctrl+,' }),
      harness &&
        selected &&
        cmd('demo', 'AI: Use demo answers', async () => {
          const next = await harness!.ai.select(null);
          aiActions.setSelected(next.selected);
        }),
      cmd('theme-system', 'Theme: Match system', () => uiActions.setTheme('system'), { icon: check(theme === 'system') }),
      cmd('theme-light', 'Theme: Light', () => uiActions.setTheme('light'), { icon: check(theme === 'light') }),
      cmd('theme-dark', 'Theme: Dark', () => uiActions.setTheme('dark'), { icon: check(theme === 'dark') }),
      cmd('shortcuts', 'Help: Keyboard shortcuts', () => uiActions.showShortcuts(), { keys: '?' }),
      cmd('reset', 'Data: Reset to demo topics…', actions.resetDemo, {
        confirm: 'Erase all your topics and restore the demo? Press Enter to confirm, Esc to cancel.',
      }),
    ];

    const topics: Item[] = order.map((id) => {
      const t = sessions[id];
      const { understood, total } = sessionStats(t);
      return {
        id: `topic:${id}`,
        group: 'Topics',
        label: t.title,
        description: `${understood}/${total} understood`,
        icon: <IconBook size={14} />,
        run: () => actions.setActiveSession(id),
      };
    });

    // Questions: the active topic first, then the others.
    const questionOrder = activeId ? [activeId, ...order.filter((id) => id !== activeId)] : order;
    const questions: Item[] = questionOrder.flatMap((tid) => {
      const t = sessions[tid];
      return Object.values(t.nodes).map((n) => {
        const depth = depthOf(t, n.id);
        return {
          id: `q:${tid}:${n.id}`,
          group: 'Questions' as const,
          label: n.title,
          description: n.anchor?.quote ? `from “${n.anchor.quote}”` : n.parentId ? 'follow-up branch' : 'topic question',
          detail: tid === activeId ? undefined : t.title,
          hay: n.messages[0]?.content,
          icon: <StatusDot understood={n.status === 'understood'} color={depthColor(depth)} size={11} />,
          run: () => {
            if (getState().activeSessionId !== tid) actions.setActiveSession(tid);
            actions.navigateTo(tid, n.id);
          },
        };
      });
    });

    return { commands: commands.filter(Boolean) as Item[], topics, questions };
  }, [sessions, order, activeId, selected, theme]);

  const items = useMemo(() => {
    const score = (it: Item): number => {
      if (!terms.length) return 1;
      const label = it.label.toLowerCase();
      const hay = `${it.description ?? ''} ${it.hay ?? ''}`.toLowerCase();
      let total = 0;
      for (const t of terms) {
        if (label.startsWith(t)) total += 4;
        else if (new RegExp(`\\b${escapeRe(t)}`).test(label)) total += 3;
        else if (label.includes(t)) total += 2;
        else if (hay.includes(t)) total += 0.5;
        else return 0;
      }
      // Prefer the whole query as written: an exact name, then a contiguous phrase.
      const phrase = terms.join(' ');
      if (label.replace(/[?.!]+$/, '') === phrase) total += 6;
      else if (label.includes(phrase)) total += 3;
      return total;
    };
    const rank = (list: Item[]) =>
      list
        .map((it) => ({ it, s: score(it) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .map((x) => x.it);
    if (commandsOnly) return rank(all.commands).slice(0, MAX_ITEMS);
    const questions = terms.length ? rank(all.questions) : all.questions.filter((q) => !q.detail);
    const topics = rank(all.topics);
    const commands = terms.length ? rank(all.commands).slice(0, 6) : [];
    // Each group is ranked; the group with the best match comes first (stable, so ties keep this order).
    const groups = [questions, topics, commands].filter((g) => g.length);
    if (terms.length) groups.sort((a, b) => score(b[0]) - score(a[0]));
    return groups.flat().slice(0, MAX_ITEMS);
  }, [all, terms.join(' '), commandsOnly]);

  useEffect(() => setIndex(0), [query]);
  useEffect(() => inputRef.current?.focus(), []);
  useLayoutEffect(() => {
    listRef.current?.querySelector('.pal-item.is-selected')?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  const execute = (it: Item | undefined) => {
    if (!it) return;
    if (it.confirm && confirming?.id !== it.id) {
      setConfirming(it);
      return;
    }
    uiActions.closePalette();
    it.run();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (confirming) setConfirming(null);
      else uiActions.closePalette();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      execute(confirming ?? items[index]);
    } else if (!confirming && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setIndex((i) => (items.length ? (i + d + items.length) % items.length : 0));
    }
  };

  let lastGroup = '';
  return (
    <div className="palette-backdrop" onMouseDown={uiActions.closePalette}>
      <div className="palette" role="dialog" aria-label="Command palette" onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="palette-input"
          value={confirming ? '' : query}
          readOnly={!!confirming}
          placeholder={confirming ? confirming.label : commandsOnly ? 'Type a command' : 'Search questions and topics, or type > for commands'}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKey}
          aria-activedescendant={items[index] ? `pal-${index}` : undefined}
          spellCheck={false}
        />
        {confirming ? (
          <div className="pal-confirm">{confirming.confirm}</div>
        ) : (
          <div className="pal-list" ref={listRef} role="listbox">
            {items.length === 0 && <div className="pal-empty">No matching {commandsOnly ? 'commands' : 'questions, topics or commands'}</div>}
            {items.map((it, i) => {
              const header = it.group !== lastGroup ? it.group : null;
              lastGroup = it.group;
              return (
                <div key={it.id}>
                  {header && !commandsOnly && <div className="pal-group">{header}</div>}
                  <div
                    id={`pal-${i}`}
                    role="option"
                    aria-selected={i === index}
                    className={cls('pal-item', i === index && 'is-selected')}
                    onMouseMove={() => i !== index && setIndex(i)}
                    onClick={() => execute(it)}
                  >
                    <span className="pal-icon">{it.icon}</span>
                    <span className="pal-label">{highlight(it.label, terms)}</span>
                    {it.description && <span className="pal-desc">{it.description}</span>}
                    {it.detail && <span className="pal-detail">{it.detail}</span>}
                    {it.keys && <span className="pal-keys">{renderKeys(it.keys)}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {!confirming && (
          <div className="pal-foot">
            <span>
              <kbd>↑</kbd>
              <kbd>↓</kbd> navigate
            </span>
            <span>
              <kbd>Enter</kbd> open
            </span>
            <span>
              <kbd>&gt;</kbd> commands
            </span>
            <span>
              <kbd>Esc</kbd> close
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function highlight(text: string, terms: string[]): ReactNode {
  if (!terms.length) return text;
  const re = new RegExp(`(${terms.map(escapeRe).join('|')})`, 'gi');
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

function renderKeys(keys: string) {
  return keys.split('+').map((k) => <kbd key={k}>{k}</kbd>);
}
