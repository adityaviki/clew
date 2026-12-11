import { useMemo, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { NavState, Session } from '../types';
import { actions, useStore } from '../store';
import { uiActions, useUi } from '../ui';
import { ancestry, cls, depthColor, isStreaming, sessionStats } from '../lib/tree';
import { IconBook, IconChevron, IconClose, IconCollapseAll, IconPlus, IconSearch, IconSidebar, StatusDot } from './icons';

export function Sidebar() {
  const sessions = useStore((s) => s.sessions);
  const order = useStore((s) => s.sessionOrder);
  const activeId = useStore((s) => s.activeSessionId);
  const navMap = useStore((s) => s.nav);
  const active = activeId ? sessions[activeId] : undefined;
  const nav = active ? (navMap[active.id] ?? { path: [active.rootId], focus: 0, start: 0 }) : undefined;

  return (
    <aside className="sidebar" aria-label="Topics and questions">
      <div className="view-header">
        <span className="view-title">Clew</span>
        <div className="view-actions">
          <button className="icon-btn" onClick={() => actions.setActiveSession(null)} title="New topic">
            <IconPlus size={16} />
          </button>
          <button className="icon-btn" onClick={actions.toggleSidebar} title="Hide sidebar (Ctrl+B)">
            <IconSidebar size={15} />
          </button>
        </div>
      </div>

      <Section title="Topics" meta={String(order.length)} className="section-topics">
        <TopicList order={order} sessions={sessions} activeId={activeId} />
      </Section>

      {active && nav && <QuestionSection key={active.id} session={active} nav={nav} />}

      <Sash />
    </aside>
  );
}

function Section({
  title,
  meta,
  actions: extra,
  className,
  children,
}: {
  title: string;
  meta?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section className={cls('side-section', open && 'is-open', className)}>
      <div className="side-section-head">
        <button className="side-section-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
          <IconChevron size={12} strokeWidth={2.4} className="side-section-chevron" />
          <span className="side-section-title">{title}</span>
          {meta && <span className="side-section-meta">{meta}</span>}
        </button>
        {open && extra && <div className="side-section-actions">{extra}</div>}
      </div>
      {open && <div className="side-section-body">{children}</div>}
    </section>
  );
}

function TopicList({ order, sessions, activeId }: { order: string[]; sessions: Record<string, Session>; activeId: string | null }) {
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  if (!order.length) return <div className="side-empty">No topics yet.</div>;
  return (
    <ul className="topic-list">
      {order.map((id) => {
        const s = sessions[id];
        const { total, understood } = sessionStats(s);
        const done = total > 0 && understood === total;
        return (
          <li key={id} className={cls('topic-row', id === activeId && 'is-active')}>
            <button className="topic-main" onClick={() => actions.setActiveSession(id)} title={s.title}>
              <IconBook size={14} className="topic-icon" />
              <span className="topic-title">{s.title}</span>
              <span className={cls('topic-progress', done && 'is-done')} title={`${understood} of ${total} understood`}>
                {understood}/{total}
              </span>
            </button>
            <button
              className={cls('topic-delete', confirmDelete === id && 'is-confirm')}
              title={confirmDelete === id ? 'Click again to delete this topic' : 'Delete topic'}
              onClick={() => (confirmDelete === id ? actions.deleteSession(id) : setConfirmDelete(id))}
              onMouseLeave={() => setConfirmDelete(null)}
            >
              {confirmDelete === id ? 'Delete?' : <IconClose size={13} />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function QuestionSection({ session, nav }: { session: Session; nav: NavState }) {
  const [filter, setFilter] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const { total, understood } = sessionStats(session);

  // Nodes matching the filter, plus their ancestors so the hierarchy stays readable.
  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return null;
    const keep = new Set<string>();
    for (const n of Object.values(session.nodes)) {
      const hay = `${n.title} ${n.messages[0]?.content ?? ''}`.toLowerCase();
      if (hay.includes(q)) ancestry(session, n.id).forEach((id) => keep.add(id));
    }
    return keep;
  }, [filter, session]);

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const collapseAll = () =>
    setCollapsed(new Set(Object.values(session.nodes).filter((n) => n.parentId && n.childIds.length).map((n) => n.id)));

  return (
    <Section
      title="Questions"
      meta={`${understood}/${total} understood`}
      className="section-questions"
      actions={
        <button className="icon-btn" onClick={collapseAll} title="Collapse all branches">
          <IconCollapseAll size={14} />
        </button>
      }
    >
      <label className="tree-filter">
        <IconSearch size={13} />
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter questions" spellCheck={false} />
      </label>
      <div className="tree" role="tree">
        {visible && visible.size === 0 ? (
          <div className="side-empty">No questions match “{filter}”.</div>
        ) : (
          <TreeNode session={session} nav={nav} id={session.rootId} depth={0} visible={visible} collapsed={collapsed} onToggle={toggle} />
        )}
      </div>
    </Section>
  );
}

function TreeNode({
  session,
  nav,
  id,
  depth,
  visible,
  collapsed,
  onToggle,
}: {
  session: Session;
  nav: NavState;
  id: string;
  depth: number;
  visible: Set<string> | null;
  collapsed: Set<string>;
  onToggle: (id: string) => void;
}) {
  const node = session.nodes[id];
  if (!node || (visible && !visible.has(id))) return null;
  const inPath = nav.path.includes(id);
  const focused = nav.path[nav.focus] === id;
  const hasKids = node.childIds.length > 0;
  const expanded = !collapsed.has(id) || !!visible;

  return (
    <>
      <div
        role="treeitem"
        aria-expanded={hasKids ? expanded : undefined}
        aria-selected={focused}
        className={cls('tree-row', inPath && 'in-path', focused && 'is-focused')}
        style={{ '--c': depthColor(depth), paddingLeft: 8 + depth * 14 } as CSSProperties}
        onClick={() => actions.navigateTo(session.id, id)}
        title={node.messages[0]?.content}
      >
        {Array.from({ length: depth }, (_, i) => (
          <span key={i} className="tree-guide" style={{ left: 15 + i * 14 }} />
        ))}
        {hasKids ? (
          <button
            className={cls('tree-chevron', expanded && 'is-open')}
            onClick={(e) => {
              e.stopPropagation();
              onToggle(id);
            }}
            aria-label={expanded ? 'Collapse' : 'Expand'}
          >
            <IconChevron size={12} strokeWidth={2.4} />
          </button>
        ) : (
          <span className="tree-chevron-spacer" />
        )}
        <StatusDot understood={node.status === 'understood'} streaming={isStreaming(node)} color={depthColor(depth)} size={11} />
        <span className="tree-title">{node.title}</span>
        {!expanded && hasKids && <span className="tree-count">{node.childIds.length}</span>}
      </div>
      {hasKids &&
        expanded &&
        node.childIds.map((c) => (
          <TreeNode key={c} session={session} nav={nav} id={c} depth={depth + 1} visible={visible} collapsed={collapsed} onToggle={onToggle} />
        ))}
    </>
  );
}

/** Drag the sidebar's right edge to resize it; double-click to reset. */
function Sash() {
  const width = useUi((s) => s.sidebarWidth);
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    document.body.classList.add('is-resizing');
    const move = (ev: PointerEvent) => uiActions.setSidebarWidth(startW + ev.clientX - startX);
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      document.body.classList.remove('is-resizing');
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };
  return <div className="sash" onPointerDown={onDown} onDoubleClick={() => uiActions.setSidebarWidth(272)} title="Drag to resize" />;
}
