import type { AiError } from '../../shared/ai';

export type Role = 'user' | 'assistant';

/** How a branch question was asked from a text selection. */
export type QuickAction = 'explain' | 'example' | 'why' | 'simpler' | 'custom';

export interface Message {
  id: string;
  role: Role;
  content: string;
  /** Answer is still arriving. */
  streaming?: boolean;
  /** Waiting for the first token. */
  thinking?: boolean;
  /** The provider failed; content holds whatever arrived before. */
  error?: AiError;
  /** The learner stopped it (or the app closed mid-answer). */
  stopped?: boolean;
  /** The answer hit the output token limit. */
  truncated?: boolean;
  /** Which model wrote this answer. */
  model?: { provider: string; name: string };
}

/** Where a branch came from in its parent thread. */
export interface Anchor {
  /** Assistant message in the parent node that this branch grew out of. */
  messageId: string;
  /** The exact text the learner selected. Absent for general follow-up branches. */
  quote?: string;
  /** Which quick action asked it, if any. */
  action?: QuickAction;
}

export type NodeStatus = 'exploring' | 'understood';

/**
 * One question thread. The first message is the question, the second the answer;
 * any further messages are in-thread follow-ups. Sub-questions live in childIds.
 */
export interface ThreadNode {
  id: string;
  parentId: string | null;
  title: string;
  anchor?: Anchor;
  messages: Message[];
  childIds: string[];
  status: NodeStatus;
  createdAt: number;
}

export interface Session {
  id: string;
  title: string;
  rootId: string;
  nodes: Record<string, ThreadNode>;
  createdAt: number;
}

/** Which threads are open as panes, side by side. path is always a root → descendant chain. */
export interface NavState {
  path: string[];
  focus: number;
  /** Index of the first fully expanded pane; panes before it fold into spines. */
  start: number;
}

export interface AppState {
  version: number;
  sessions: Record<string, Session>;
  sessionOrder: string[];
  activeSessionId: string | null;
  nav: Record<string, NavState>;
  view: 'panes' | 'map';
  sidebarOpen: boolean;
}
