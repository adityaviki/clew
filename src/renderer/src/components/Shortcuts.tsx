import { useEffect } from 'react';
import { uiActions } from '../ui';
import { IconClose } from './icons';

const SHORTCUTS: [string[], string][] = [
  [['Select text'], 'Ask about it as a new branch'],
  [['Ctrl', 'K'], 'Search questions, topics and commands'],
  [['Ctrl', 'Shift', 'P'], 'Command palette'],
  [['←', '→'], 'Move between open threads'],
  [['/'], 'Ask a follow-up in the focused thread'],
  [['Ctrl', 'Enter'], 'Ask as a new branch (in the composer)'],
  [['Esc'], 'Stop an answer (in the composer)'],
  [['U'], 'Mark the focused thread understood'],
  [['M'], 'Switch between threads and map'],
  [['X'], 'Close the focused thread'],
  [['Ctrl', 'B'], 'Show or hide the sidebar'],
  [['Ctrl', ','], 'Choose the AI provider and model'],
  [['?'], 'Show this list'],
];

export function Shortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && uiActions.showShortcuts(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="modal-backdrop" onMouseDown={() => uiActions.showShortcuts(false)}>
      <div className="modal shortcuts-modal" role="dialog" aria-label="Keyboard shortcuts" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Keyboard shortcuts</h3>
          <button className="icon-btn" onClick={() => uiActions.showShortcuts(false)} title="Close (Esc)">
            <IconClose size={16} />
          </button>
        </div>
        <dl className="shortcut-list">
          {SHORTCUTS.map(([keys, label]) => (
            <div key={label}>
              <dd>{label}</dd>
              <dt>
                {keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </dt>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
