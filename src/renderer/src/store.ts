import { useSyncExternalStore } from 'react';
import type { AppState, Message, NavState, QuickAction, Session, ThreadNode } from './types';
import { createSeedState } from './mock/seed';
import { streamAnswer } from './ai/agent';
import { getAi, modelLabel } from './ai/settings';
import { ancestry, clamp, descendants, titleFromQuestion, titleFromQuote } from './lib/tree';

const STORAGE_KEY = 'learning-harness:state';
const STATE_VERSION = 1;

// ── Tiny external store ─────────────────────────────────────────────────

const listeners = new Set<() => void>();
let state: AppState = loadState();
let saveTimer: number | undefined;

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed.version === STATE_VERSION) return settleStreams(parsed);
    }
  } catch {
    /* corrupt or unavailable storage: fall back to the demo data */
  }
  return createSeedState(STATE_VERSION);
}

/** Closing or reloading cuts answers off mid-stream; mark those as stopped so they can be retried. */
function settleStreams(s: AppState): AppState {
  for (const session of Object.values(s.sessions))
    for (const node of Object.values(session.nodes))
      for (const m of node.messages)
        if (m.streaming || m.thinking) {
          m.streaming = false;
          m.thinking = false;
          m.stopped = true;
        }
  return s;
}

export function getState(): AppState {
  return state;
}

function setState(update: (s: AppState) => AppState) {
  const next = update(state);
  if (next === state) return;
  state = next;
  listeners.forEach((l) => l());
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }, 300);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

// ── Immutable update helpers ────────────────────────────────────────────

function withSession(s: AppState, sid: string, fn: (x: Session) => Session): AppState {
  const cur = s.sessions[sid];
  if (!cur) return s;
  const next = fn(cur);
  return next === cur ? s : { ...s, sessions: { ...s.sessions, [sid]: next } };
}

function withNode(s: AppState, sid: string, nid: string, fn: (n: ThreadNode) => ThreadNode): AppState {
  return withSession(s, sid, (sess) => {
    const cur = sess.nodes[nid];
    if (!cur) return sess;
    const next = fn(cur);
    return next === cur ? sess : { ...sess, nodes: { ...sess.nodes, [nid]: next } };
  });
}

export function navOf(s: AppState, sid: string): NavState {
  return s.nav[sid] ?? { path: [s.sessions[sid].rootId], focus: 0, start: 0 };
}

function withNav(s: AppState, sid: string, fn: (n: NavState) => NavState): AppState {
  if (!s.sessions[sid]) return s;
  const cur = navOf(s, sid);
  const next = fn(cur);
  return next === cur ? s : { ...s, nav: { ...s.nav, [sid]: next } };
}

let idCounter = 0;
const uid = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// ── Answer streaming ────────────────────────────────────────────────────

/** One abort controller per answer being written, keyed by message id. */
const running = new Map<string, AbortController>();

function stopMessages(messageIds: Iterable<string>) {
  for (const id of messageIds) running.get(id)?.abort();
}

const messageIdsOf = (sess: Session, nodeIds: Iterable<string>) =>
  [...nodeIds].flatMap((id) => sess.nodes[id]?.messages.map((m) => m.id) ?? []);

async function runAnswer(sid: string, nodeId: string, messageId: string) {
  const session = state.sessions[sid];
  if (!session?.nodes[nodeId]) return;
  const controller = new AbortController();
  running.get(messageId)?.abort();
  running.set(messageId, controller);

  const patch = (fn: (m: Message) => Message) =>
    setState((s) =>
      withNode(s, sid, nodeId, (n) => {
        const i = n.messages.findIndex((m) => m.id === messageId);
        if (i < 0) return n;
        const messages = n.messages.slice();
        messages[i] = fn(messages[i]);
        return { ...n, messages };
      }),
    );
  patch((m) => ({ ...m, model: modelLabel(getAi().selected) }));
  try {
    for await (const event of streamAnswer({ session, nodeId, messageId }, controller.signal)) {
      if (!state.sessions[sid]?.nodes[nodeId]) return; // branch deleted mid-answer
      if (event.type === 'text') {
        patch((m) => ({ ...m, thinking: false, content: m.content + event.text }));
      } else if (event.type === 'done') {
        if (event.finishReason === 'length') patch((m) => ({ ...m, truncated: true }));
      } else if (event.error.kind === 'aborted') {
        patch((m) => ({ ...m, stopped: true }));
      } else {
        patch((m) => ({ ...m, error: event.error }));
      }
    }
  } catch (err) {
    patch((m) => ({ ...m, error: { kind: 'unknown', message: err instanceof Error ? err.message : String(err) } }));
  } finally {
    if (running.get(messageId) === controller) running.delete(messageId);
    patch((m) => ({ ...m, streaming: false, thinking: false }));
  }
}

const pendingAnswer = (): Message => ({ id: uid('m'), role: 'assistant', content: '', streaming: true, thinking: true });

// ── Actions ─────────────────────────────────────────────────────────────

export const actions = {
  setActiveSession(id: string | null) {
    setState((s) => ({ ...s, activeSessionId: id, view: 'panes' }));
  },

  setView(view: AppState['view']) {
    setState((s) => (s.view === view ? s : { ...s, view }));
  },

  toggleSidebar() {
    setState((s) => ({ ...s, sidebarOpen: !s.sidebarOpen }));
  },

  focusPane(sid: string, index: number) {
    setState((s) =>
      withNav(s, sid, (nav) => {
        const focus = clamp(index, 0, nav.path.length - 1);
        return focus === nav.focus ? nav : { ...nav, focus };
      }),
    );
  },

  focusRelative(sid: string, delta: number) {
    const nav = navOf(state, sid);
    actions.focusPane(sid, nav.focus + delta);
  },

  setWindowStart(sid: string, start: number) {
    setState((s) => withNav(s, sid, (nav) => (nav.start === start ? nav : { ...nav, start })));
  },

  /** Open a thread from anywhere (sidebar, map, breadcrumbs). Keeps deeper panes if it's already open. */
  navigateTo(sid: string, nodeId: string) {
    setState((s) => {
      const sess = s.sessions[sid];
      if (!sess?.nodes[nodeId]) return s;
      const next = withNav(s, sid, (nav) => {
        const i = nav.path.indexOf(nodeId);
        if (i >= 0) return i === nav.focus ? nav : { ...nav, focus: i };
        const path = ancestry(sess, nodeId);
        return { ...nav, path, focus: path.length - 1 };
      });
      return next.view === 'panes' ? next : { ...next, view: 'panes' };
    });
  },

  /** Open a child thread to the right of the pane at fromIndex, replacing anything deeper. */
  openChild(sid: string, fromIndex: number, childId: string) {
    setState((s) =>
      withNav(s, sid, (nav) => {
        if (nav.path[fromIndex + 1] === childId) return { ...nav, focus: fromIndex + 1 };
        return { ...nav, path: [...nav.path.slice(0, fromIndex + 1), childId], focus: fromIndex + 1 };
      }),
    );
  },

  closePane(sid: string, index: number) {
    if (index <= 0) return;
    setState((s) =>
      withNav(s, sid, (nav) => ({ ...nav, path: nav.path.slice(0, index), focus: Math.min(nav.focus, index - 1) })),
    );
  },

  toggleUnderstood(sid: string, nodeId: string) {
    setState((s) =>
      withNode(s, sid, nodeId, (n) => ({ ...n, status: n.status === 'understood' ? 'exploring' : 'understood' })),
    );
  },

  rename(sid: string, nodeId: string, title: string) {
    const t = title.trim();
    if (!t) return;
    setState((s) => withNode(s, sid, nodeId, (n) => (n.title === t ? n : { ...n, title: t })));
  },

  deleteBranch(sid: string, nodeId: string) {
    setState((s) => {
      const sess = s.sessions[sid];
      const node = sess?.nodes[nodeId];
      if (!node?.parentId) return s;
      const gone = new Set([nodeId, ...descendants(sess, nodeId)]);
      stopMessages(messageIdsOf(sess, gone));
      const nodes = { ...sess.nodes };
      gone.forEach((id) => delete nodes[id]);
      const parent = nodes[node.parentId];
      nodes[node.parentId] = { ...parent, childIds: parent.childIds.filter((c) => c !== nodeId) };
      const next = withSession(s, sid, (x) => ({ ...x, nodes }));
      return withNav(next, sid, (nav) => {
        const i = nav.path.findIndex((id) => gone.has(id));
        if (i < 0) return nav;
        return { ...nav, path: nav.path.slice(0, i), focus: Math.min(nav.focus, i - 1) };
      });
    });
  },

  /** Ask a sub-question. With a quote, it is anchored to that text in the parent's answer. */
  askBranch(opts: { sid: string; parentId: string; messageId: string; question: string; quote?: string; action: QuickAction }) {
    const { sid, parentId, messageId, question, quote, action } = opts;
    const childId = uid('n');
    const answer = pendingAnswer();
    setState((s) => {
      const sess = s.sessions[sid];
      const parent = sess?.nodes[parentId];
      if (!parent) return s;
      const child: ThreadNode = {
        id: childId,
        parentId,
        title: quote ? titleFromQuote(quote) : titleFromQuestion(question),
        anchor: { messageId, quote, action: action === 'custom' ? undefined : action },
        messages: [{ id: uid('m'), role: 'user', content: question }, answer],
        childIds: [],
        status: 'exploring',
        createdAt: Date.now(),
      };
      const next = withSession(s, sid, (x) => ({
        ...x,
        nodes: { ...x.nodes, [childId]: child, [parentId]: { ...parent, childIds: [...parent.childIds, childId] } },
      }));
      return withNav(next, sid, (nav) => {
        let base = nav.path;
        let i = base.indexOf(parentId);
        if (i < 0) {
          base = ancestry(sess, parentId);
          i = base.length - 1;
        }
        return { ...nav, path: [...base.slice(0, i + 1), childId], focus: i + 1 };
      });
    });
    void runAnswer(sid, childId, answer.id);
    return childId;
  },

  /** Continue the same thread with another question (no new branch). */
  askFollowUp(sid: string, nodeId: string, question: string) {
    const answer = pendingAnswer();
    setState((s) => {
      if (!s.sessions[sid]?.nodes[nodeId]) return s;
      return withNode(s, sid, nodeId, (n) => ({
        ...n,
        messages: [...n.messages, { id: uid('m'), role: 'user', content: question }, answer],
      }));
    });
    void runAnswer(sid, nodeId, answer.id);
  },

  /** Stop every answer that is still being written. */
  stopAll() {
    stopMessages([...running.keys()]);
  },

  /** Stop an answer that is still being written; what arrived so far is kept. */
  stopAnswer(messageId: string) {
    stopMessages([messageId]);
  },

  /** Write an answer again from scratch (after an error, a stop, or to get a fresh take). */
  retryAnswer(sid: string, nodeId: string, messageId: string) {
    let found = false;
    setState((s) =>
      withNode(s, sid, nodeId, (n) => {
        const i = n.messages.findIndex((m) => m.id === messageId && m.role === 'assistant');
        if (i < 0) return n;
        found = true;
        const messages = n.messages.slice();
        messages[i] = { id: messageId, role: 'assistant', content: '', streaming: true, thinking: true };
        return { ...n, messages };
      }),
    );
    if (found) void runAnswer(sid, nodeId, messageId);
  },

  /** Start a new topic. */
  createSession(question: string) {
    const q = question.trim();
    if (!q) return;
    const sid = uid('s');
    const rootId = uid('n');
    const answer = pendingAnswer();
    const root: ThreadNode = {
      id: rootId,
      parentId: null,
      title: titleFromQuestion(q),
      messages: [{ id: uid('m'), role: 'user', content: q }, answer],
      childIds: [],
      status: 'exploring',
      createdAt: Date.now(),
    };
    const session: Session = {
      id: sid,
      title: titleFromQuestion(q.replace(/\?$/, '')),
      rootId,
      nodes: { [rootId]: root },
      createdAt: Date.now(),
    };
    setState((s) => ({
      ...s,
      sessions: { ...s.sessions, [sid]: session },
      sessionOrder: [sid, ...s.sessionOrder],
      activeSessionId: sid,
      nav: { ...s.nav, [sid]: { path: [rootId], focus: 0, start: 0 } },
      view: 'panes',
    }));
    void runAnswer(sid, rootId, answer.id);
  },

  deleteSession(sid: string) {
    setState((s) => {
      if (!s.sessions[sid]) return s;
      stopMessages(messageIdsOf(s.sessions[sid], Object.keys(s.sessions[sid].nodes)));
      const sessions = { ...s.sessions };
      delete sessions[sid];
      const nav = { ...s.nav };
      delete nav[sid];
      const sessionOrder = s.sessionOrder.filter((id) => id !== sid);
      const activeSessionId = s.activeSessionId === sid ? (sessionOrder[0] ?? null) : s.activeSessionId;
      return { ...s, sessions, nav, sessionOrder, activeSessionId };
    });
  },

  resetDemo() {
    stopMessages([...running.keys()]);
    setState(() => createSeedState(STATE_VERSION));
  },
};
