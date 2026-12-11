import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react';
import type { AiError, AiErrorKind } from '../../../shared/ai';
import type { Message, Session, ThreadNode } from '../types';
import { actions } from '../store';
import { aiActions } from '../ai/settings';
import { RichText, type AnchorSpec } from '../lib/richtext';
import { cls, depthColor, descendants, isStreaming } from '../lib/tree';
import { revealAnchor } from '../lib/dom';
import { Composer } from './Composer';
import {
  IconAlert,
  IconBook,
  IconBranch,
  IconCheck,
  IconClose,
  IconCornerUpLeft,
  IconMore,
  IconPencil,
  IconRefresh,
  IconTrash,
  StatusDot,
} from './icons';

export interface PaneSlot {
  left: number;
  width: number;
  full: boolean;
}

interface Props {
  session: Session;
  node: ThreadNode;
  index: number;
  slot: PaneSlot;
  paneWidth: number;
  focused: boolean;
  parentVisible: boolean;
  activeChildId?: string;
}

export function Pane({ session, node, index, slot, paneWidth, focused, parentVisible, activeChildId }: Props) {
  const sid = session.id;
  const color = depthColor(index);
  const childColor = depthColor(index + 1);
  const parent = node.parentId ? session.nodes[node.parentId] : undefined;
  const collapsed = !slot.full;
  const busy = isStreaming(node);
  const understood = node.status === 'understood';
  const bodyRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);

  const openChild = useCallback((childId: string) => actions.openChild(sid, index, childId), [sid, index]);

  // When a new question lands in this thread, bring it to the top so the answer streams in below it.
  const count = node.messages.length;
  const prevCount = useRef(count);
  useEffect(() => {
    if (count > prevCount.current) {
      const body = bodyRef.current;
      const questions = body?.querySelectorAll<HTMLElement>('.msg-user');
      const last = questions?.[questions.length - 1];
      if (body && last) body.scrollTo({ top: last.offsetTop - 16, behavior: 'smooth' });
    }
    prevCount.current = count;
  }, [count]);

  // Group sub-questions under the answer they grew from.
  const assistantIds = node.messages.filter((m) => m.role === 'assistant').map((m) => m.id);
  const byMessage = new Map<string, ThreadNode[]>();
  for (const id of node.childIds) {
    const c = session.nodes[id];
    if (!c) continue;
    const mid = c.anchor && assistantIds.includes(c.anchor.messageId) ? c.anchor.messageId : assistantIds[0];
    byMessage.set(mid, [...(byMessage.get(mid) ?? []), c]);
  }

  const backToParent = (e: ReactMouseEvent) => {
    e.stopPropagation();
    actions.focusPane(sid, index - 1);
    revealAnchor(index - 1, node.id, parentVisible ? 0 : 450);
  };

  return (
    <section
      className={cls('pane', focused && 'is-focused', collapsed && 'is-collapsed')}
      data-pane-index={index}
      data-node-id={node.id}
      style={{ left: slot.left, width: slot.width, '--c': color } as CSSProperties}
      onMouseDown={() => !collapsed && actions.focusPane(sid, index)}
    >
      <div className="pane-inner" style={{ width: paneWidth }} inert={collapsed}>
        <header className="pane-header">
          <div className="pane-tab">
            <StatusDot understood={understood} streaming={busy} color={color} size={11} />
            {editing ? (
              <TitleEditor
                initial={node.title}
                onDone={(t) => {
                  if (t != null) actions.rename(sid, node.id, t);
                  setEditing(false);
                }}
              />
            ) : (
              <h2 className="pane-title" onDoubleClick={() => setEditing(true)} title="Double-click to rename">
                {node.title}
              </h2>
            )}
            <div className="pane-actions">
              <button
                className={cls('understood-btn', understood && 'is-on')}
                onClick={() => actions.toggleUnderstood(sid, node.id)}
                title="Toggle understood (U)"
              >
                <IconCheck size={12} strokeWidth={2.6} />
                {understood ? 'Understood' : 'Mark understood'}
              </button>
              <PaneMenu
                canDelete={!!node.parentId}
                questionCount={1 + descendants(session, node.id).length}
                onRename={() => setEditing(true)}
                onDelete={() => actions.deleteBranch(sid, node.id)}
              />
              {index > 0 && (
                <button className="icon-btn" onClick={() => actions.closePane(sid, index)} title="Close thread (X)">
                  <IconClose size={14} />
                </button>
              )}
            </div>
          </div>
          <div className="pane-crumb">
          {parent ? (
            <button className="pane-from" onClick={backToParent} title="Jump back to where this question came from">
              <IconCornerUpLeft size={13} />
              {node.anchor?.quote ? (
                <span>
                  from <span className="pane-from-quote">“{node.anchor.quote}”</span>
                </span>
              ) : (
                <span>follow-up branch</span>
              )}
              <span className="pane-from-in">in {parent.title}</span>
            </button>
          ) : (
            <div className="pane-from is-root">
              <IconBook size={12} /> Topic · {session.title}
            </div>
          )}
          </div>
        </header>

        <div className="pane-body" ref={bodyRef}>
          {node.messages.map((m, mi) =>
            m.role === 'user' ? (
              <div key={m.id} className="msg msg-user">
                <div className="msg-label">{mi === 0 ? 'You asked' : 'Follow-up'}</div>
                <div className="msg-user-text">{m.content}</div>
              </div>
            ) : (
              <AssistantMessage
                key={m.id}
                message={m}
                sid={sid}
                nodeId={node.id}
                session={session}
                branches={byMessage.get(m.id) ?? []}
                activeChildId={activeChildId}
                childColor={childColor}
                onOpen={openChild}
              />
            ),
          )}
        </div>

        <Composer
          busy={busy}
          onStop={() => node.messages.filter((m) => m.streaming).forEach((m) => actions.stopAnswer(m.id))}
          onAsk={(q) => actions.askFollowUp(sid, node.id, q)}
          onBranch={(q) => {
            const lastAnswer = [...node.messages].reverse().find((m) => m.role === 'assistant');
            if (lastAnswer)
              actions.askBranch({ sid, parentId: node.id, messageId: lastAnswer.id, question: q, action: 'custom' });
          }}
        />
      </div>

      <button className="spine" onClick={() => actions.focusPane(sid, index)} title={`Expand “${node.title}”`} tabIndex={collapsed ? 0 : -1}>
        <StatusDot understood={understood} streaming={busy} color={color} size={11} />
        <span className="spine-title">{node.title}</span>
        {node.childIds.length > 0 && (
          <span className="spine-count" title={`${node.childIds.length} branches`}>
            <IconBranch size={11} />
            {node.childIds.length}
          </span>
        )}
      </button>
    </section>
  );
}

function AssistantMessage({
  message: m,
  sid,
  nodeId,
  session,
  branches,
  activeChildId,
  childColor,
  onOpen,
}: {
  message: Message;
  sid: string;
  nodeId: string;
  session: Session;
  branches: ThreadNode[];
  activeChildId?: string;
  childColor: string;
  onOpen: (childId: string) => void;
}) {
  const anchors: AnchorSpec[] = branches
    .filter((c) => c.anchor?.quote)
    .map((c) => ({
      childId: c.id,
      quote: c.anchor!.quote!,
      color: childColor,
      title: c.title,
      understood: c.status === 'understood',
      active: c.id === activeChildId,
    }));

  return (
    <div
      className={cls('msg msg-assistant', m.streaming && 'is-streaming')}
      data-message-id={m.id}
      data-node-id={nodeId}
      data-role="assistant"
    >
      {m.thinking ? (
        <div className="thinking" aria-label="Thinking">
          <span />
          <span />
          <span />
        </div>
      ) : (
        m.content && <RichText content={m.content} anchors={anchors} onAnchorClick={onOpen} />
      )}
      {!m.streaming && (
        <AnswerStatus
          message={m}
          isLast={session.nodes[nodeId]?.messages.at(-1)?.id === m.id}
          canRegenerate={branches.length === 0}
          onRetry={() => actions.retryAnswer(sid, nodeId, m.id)}
        />
      )}
      {branches.length > 0 && !m.streaming && (
        <div className="branches">
          <span className="branches-label">
            <IconBranch size={13} />
            {branches.length} {branches.length === 1 ? 'branch' : 'branches'}
          </span>
          {branches.map((c) => {
            const deeper = descendants(session, c.id).length;
            return (
              <button
                key={c.id}
                data-chip-node={c.id}
                className={cls('branch-chip', c.id === activeChildId && 'is-active')}
                style={{ '--c': childColor } as CSSProperties}
                onClick={() => onOpen(c.id)}
                title={deeper ? `${c.title} · ${deeper} deeper question${deeper > 1 ? 's' : ''}` : c.title}
              >
                <StatusDot understood={c.status === 'understood'} streaming={isStreaming(c)} color={childColor} size={12} />
                {c.title}
                {deeper > 0 && <span className="branch-chip-sub">+{deeper}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const ERROR_TITLE: Record<AiErrorKind, string> = {
  auth: 'The provider rejected the API key',
  quota: 'Out of credits',
  'rate-limit': 'Too many requests right now',
  model: 'That model isn’t available',
  context: 'Too much context for this model',
  network: 'Couldn’t reach the provider',
  config: 'The AI provider isn’t set up',
  refused: 'The model declined to answer',
  aborted: 'Stopped',
  unknown: 'Something went wrong',
};

const ERROR_HINT: Partial<Record<AiErrorKind, string>> = {
  auth: 'Check the key in Settings: it may be mistyped, revoked, or for another provider.',
  quota: 'Add credits with your provider, or switch to another model.',
  'rate-limit': 'Wait a moment, then retry.',
  model: 'Choose another model in Settings.',
  context: 'Ask in a branch nearer the top of the topic, or pick a model with a larger context window.',
  network: 'Check your connection (or that your local model server is running), then retry.',
};

const SETTINGS_KINDS = new Set<AiErrorKind>(['auth', 'quota', 'model', 'config', 'context']);

function AnswerStatus({
  message: m,
  isLast,
  canRegenerate,
  onRetry,
}: {
  message: Message;
  isLast: boolean;
  canRegenerate: boolean;
  onRetry: () => void;
}) {
  if (m.error) return <ErrorCard error={m.error} partial={Boolean(m.content)} reveal={isLast} onRetry={onRetry} />;
  const flag = m.stopped
    ? m.content
      ? 'Stopped early'
      : 'Stopped before the answer started'
    : m.truncated
      ? 'Cut off at the length limit'
      : null;
  if (!flag && !m.model) return null;
  return (
    <div className={cls('msg-meta', flag && 'has-flag')}>
      {flag && <span className="msg-flag">{flag}</span>}
      {m.model && (
        <span className="msg-model" title={`Answered by ${m.model.name} via ${m.model.provider}`}>
          {m.model.provider === 'Demo' ? 'Demo answer' : `${m.model.name} · ${m.model.provider}`}
        </span>
      )}
      {(flag || canRegenerate) && (
        <button className="msg-action" onClick={onRetry} title="Write this answer again">
          <IconRefresh size={12} />
          {flag ? 'Retry' : 'Regenerate'}
        </button>
      )}
    </div>
  );
}

function ErrorCard({ error, partial, reveal, onRetry }: { error: AiError; partial: boolean; reveal: boolean; onRetry: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // A fresh error at the end of the thread shouldn't sit below the fold.
  useEffect(() => {
    if (reveal) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [reveal]);
  return (
    <div className="answer-error" role="alert" ref={ref}>
      <IconAlert size={16} />
      <div className="answer-error-body">
        <strong>
          {ERROR_TITLE[error.kind]}
          {partial ? ' — the answer above is incomplete' : ''}
        </strong>
        <p>{error.message}</p>
        {ERROR_HINT[error.kind] && <p className="answer-error-hint">{ERROR_HINT[error.kind]}</p>}
        <div className="answer-error-actions">
          <button className="btn" onClick={onRetry}>
            <IconRefresh size={13} /> Retry
          </button>
          {SETTINGS_KINDS.has(error.kind) && (
            <button className="btn btn-quiet" onClick={aiActions.openSettings}>
              Open settings
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function TitleEditor({ initial, onDone }: { initial: string; onDone: (title: string | null) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <input
      className="pane-title-input"
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => onDone(value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onDone(value);
        if (e.key === 'Escape') onDone(null);
      }}
    />
  );
}

function PaneMenu({
  canDelete,
  questionCount,
  onRename,
  onDelete,
}: {
  canDelete: boolean;
  questionCount: number;
  onRename: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        setOpen(false);
        setConfirming(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="menu-wrap" ref={ref}>
      <button className="icon-btn" onClick={() => setOpen((o) => !o)} title="More actions">
        <IconMore size={16} />
      </button>
      {open && (
        <div className="menu" role="menu">
          <button
            onClick={() => {
              setOpen(false);
              onRename();
            }}
          >
            <IconPencil size={14} /> Rename
          </button>
          {canDelete &&
            (confirming ? (
              <button className="is-danger is-confirm" onClick={onDelete}>
                <IconTrash size={14} /> Delete {questionCount} question{questionCount > 1 ? 's' : ''}? Click again
              </button>
            ) : (
              <button className="is-danger" onClick={() => setConfirming(true)}>
                <IconTrash size={14} /> Delete this branch
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
