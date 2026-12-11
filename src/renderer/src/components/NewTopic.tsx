import { useState } from 'react';
import { actions, useStore } from '../store';
import { aiActions, useAi } from '../ai/settings';
import { cls, sessionStats } from '../lib/tree';
import { IconArrowUp, IconBook, IconBranch, IconMap, IconSpark } from './icons';

const SUGGESTIONS = [
  'How does a jet engine work?',
  'What is a neural network?',
  'How do vaccines train the immune system?',
  'Why does inflation happen?',
];

/** The welcome page: start a topic, reopen a recent one, learn the three moves. */
export function NewTopic() {
  const [q, setQ] = useState('');
  const sessions = useStore((s) => s.sessions);
  const order = useStore((s) => s.sessionOrder);
  const selected = useAi((s) => s.selected);

  return (
    <div className="welcome">
      <div className="welcome-inner">
        <header className="welcome-head">
          <h1>Clew</h1>
          <p>Ask a question, then select anything in the answer to dig deeper. Every sub-question opens beside the answer it came from.</p>
        </header>

        <form
          className="welcome-ask"
          onSubmit={(e) => {
            e.preventDefault();
            actions.createSession(q);
          }}
        >
          <textarea
            autoFocus
            rows={2}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                actions.createSession(q);
              }
            }}
            placeholder="What do you want to understand?"
            aria-label="Your question"
          />
          <button type="submit" className="send-btn" disabled={!q.trim()} title="Start (Enter)">
            <IconArrowUp size={16} />
          </button>
        </form>
        <div className={cls('welcome-provider', !selected && 'is-demo')}>
          <span className="status-model-dot" />
          {selected ? (
            <span>
              Answering with <strong>{selected.modelName}</strong> via {selected.providerName}
            </span>
          ) : (
            <span>Answers are demo examples until you connect an AI provider</span>
          )}
          <button className="link-btn" onClick={aiActions.openSettings}>
            {selected ? 'Change' : 'Connect a provider'}
          </button>
        </div>

        <div className="welcome-cols">
          <section>
            <h2>Start</h2>
            <ul className="welcome-list">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button className="welcome-link" onClick={() => actions.createSession(s)}>
                    <IconSpark size={14} /> {s}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2>Recent</h2>
            {order.length ? (
              <ul className="welcome-list">
                {order.slice(0, 6).map((id) => {
                  const t = sessions[id];
                  const { understood, total } = sessionStats(t);
                  return (
                    <li key={id}>
                      <button className="welcome-link" onClick={() => actions.setActiveSession(id)}>
                        <IconBook size={14} /> {t.title}
                        <span className="welcome-link-meta">
                          {understood}/{total} understood
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="welcome-muted">Your topics will appear here.</p>
            )}
          </section>
        </div>

        <section className="welcome-tips">
          <h2>How it works</h2>
          <div className="tips">
            <div className="tip">
              <IconBranch size={16} />
              <div>
                <strong>Select to branch</strong>
                <p>Select any phrase in an answer and ask about it. The answer opens beside the one it came from.</p>
              </div>
            </div>
            <div className="tip">
              <IconSpark size={16} />
              <div>
                <strong>Follow up or fork</strong>
                <p>
                  <kbd>Enter</kbd> continues the thread; <kbd>Ctrl</kbd>+<kbd>Enter</kbd> starts a new branch.
                </p>
              </div>
            </div>
            <div className="tip">
              <IconMap size={16} />
              <div>
                <strong>See the whole topic</strong>
                <p>
                  <kbd>M</kbd> shows the map; <kbd>Ctrl</kbd>+<kbd>K</kbd> finds any question.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
