import { actions, useStore } from '../store';
import { aiActions, useAi } from '../ai/settings';
import { uiActions } from '../ui';
import { cls, sessionStats } from '../lib/tree';
import { IconCheck, IconCommand, IconKeyboard, IconRefresh } from './icons';

/** The thin bar along the bottom: which model answers, what's running, and progress. */
export function StatusBar() {
  const selected = useAi((s) => s.selected);
  const session = useStore((s) => (s.activeSessionId ? s.sessions[s.activeSessionId] : undefined));

  const streaming = session
    ? Object.values(session.nodes).reduce((n, node) => n + node.messages.filter((m) => m.streaming).length, 0)
    : 0;
  const stats = session ? sessionStats(session) : null;

  return (
    <footer className="statusbar">
      <div className="status-group">
        <button
          className={cls('status-item status-model', !selected && 'is-demo')}
          onClick={aiActions.openSettings}
          title={selected ? `Answers come from ${selected.modelName} via ${selected.providerName}. Click to change (Ctrl+,)` : 'Answers are demo examples. Click to connect an AI provider (Ctrl+,)'}
        >
          <span className="status-model-dot" />
          {selected ? selected.modelName : 'Demo answers'}
          {selected && <span className="status-dim">{selected.providerName}</span>}
        </button>
        {streaming > 0 && (
          <button className="status-item" onClick={actions.stopAll} title="Stop all answers">
            <IconRefresh size={12} className="spin" />
            {streaming === 1 ? 'Answering…' : `${streaming} answers…`}
            <span className="status-dim">stop</span>
          </button>
        )}
      </div>
      <div className="status-group">
        {stats && (
          <span className="status-item is-static" title={`${stats.understood} of ${stats.total} questions in this topic marked understood`}>
            <IconCheck size={12} strokeWidth={2.4} />
            {stats.understood}/{stats.total} understood
          </span>
        )}
        <button className="status-item" onClick={() => uiActions.openPalette('>')} title="Command palette (Ctrl+Shift+P)">
          <IconCommand size={12} />
        </button>
        <button className="status-item" onClick={() => uiActions.showShortcuts()} title="Keyboard shortcuts (?)">
          <IconKeyboard size={13} />
        </button>
      </div>
    </footer>
  );
}
