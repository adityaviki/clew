import { Fragment, type CSSProperties } from 'react';
import type { AppState, NavState, Session } from '../types';
import { actions } from '../store';
import { uiActions } from '../ui';
import { cls, depthColor } from '../lib/tree';
import { revealAnchor } from '../lib/dom';
import { IconChevron, IconColumns, IconMap, IconSearch } from './icons';

interface Props {
  session?: Session;
  nav?: NavState;
  view: AppState['view'];
}

/** Breadcrumbs of the open path, a search box in the middle, and the view switch. */
export function TitleBar({ session, nav, view }: Props) {
  return (
    <header className="titlebar">
      <nav className="crumbs" aria-label="Current question path">
        {session && nav ? (
          nav.path.map((id, i) => {
            const node = session.nodes[id];
            if (!node) return null;
            return (
              <Fragment key={id}>
                {i > 0 && <IconChevron size={12} className="crumb-sep" />}
                <button
                  className={cls('crumb', i === nav.focus && 'is-focused', i > nav.focus && 'is-ahead')}
                  style={{ '--c': depthColor(i) } as CSSProperties}
                  onClick={() => {
                    actions.navigateTo(session.id, id);
                    if (nav.path[i + 1]) revealAnchor(i, nav.path[i + 1], 450);
                  }}
                  title={node.messages[0]?.content}
                >
                  <span className="crumb-dot" />
                  {node.title}
                </button>
              </Fragment>
            );
          })
        ) : (
          <span className="crumb is-focused">Welcome</span>
        )}
      </nav>

      <button className="command-center" onClick={() => uiActions.openPalette('')} title="Search questions, topics and commands">
        <IconSearch size={13} />
        <span className="command-center-text">{session ? session.title : 'Search questions and commands'}</span>
        <kbd>Ctrl</kbd>
        <kbd>K</kbd>
      </button>

      <div className="titlebar-right">
        {session && (
          <div className="segmented" role="tablist" aria-label="View">
            <button role="tab" aria-selected={view === 'panes'} className={cls(view === 'panes' && 'is-on')} onClick={() => actions.setView('panes')} title="Threads side by side (M)">
              <IconColumns size={14} /> Threads
            </button>
            <button role="tab" aria-selected={view === 'map'} className={cls(view === 'map' && 'is-on')} onClick={() => actions.setView('map')} title="Map of the whole topic (M)">
              <IconMap size={14} /> Map
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
