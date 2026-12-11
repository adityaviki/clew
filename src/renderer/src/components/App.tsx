import { useEffect, type CSSProperties } from 'react';
import { actions, getState, navOf, useStore } from '../store';
import { aiActions, useAi } from '../ai/settings';
import { getUi, uiActions, useUi } from '../ui';
import { cls } from '../lib/tree';
import { focusComposer } from '../lib/dom';
import { ActivityBar } from './ActivityBar';
import { Sidebar } from './Sidebar';
import { TitleBar } from './TitleBar';
import { StatusBar } from './StatusBar';
import { PaneStrip } from './PaneStrip';
import { MapView } from './MapView';
import { NewTopic } from './NewTopic';
import { SelectionPopover } from './SelectionPopover';
import { SettingsModal } from './SettingsModal';
import { CommandPalette } from './CommandPalette';
import { Shortcuts } from './Shortcuts';

export function App() {
  const activeId = useStore((s) => s.activeSessionId);
  const session = useStore((s) => (s.activeSessionId ? s.sessions[s.activeSessionId] : undefined));
  const nav = useStore((s) => (s.activeSessionId ? s.nav[s.activeSessionId] : undefined));
  const view = useStore((s) => s.view);
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const settingsOpen = useAi((s) => s.settingsOpen);
  const paletteOpen = useUi((s) => s.palette.open);
  const shortcutsOpen = useUi((s) => s.shortcutsOpen);
  const sidebarWidth = useUi((s) => s.sidebarWidth);

  useGlobalShortcuts();
  const navOrRoot = session ? (nav ?? { path: [session.rootId], focus: 0, start: 0 }) : undefined;

  return (
    <div className={cls('app', !sidebarOpen && 'sidebar-closed')} style={{ '--sidebar-w': `${sidebarWidth}px` } as CSSProperties}>
      <ActivityBar />
      {sidebarOpen && <Sidebar />}
      <main className="main">
        <TitleBar session={session} nav={navOrRoot} view={view} />
        <div className="workbench">
          {activeId && session && navOrRoot ? (
            view === 'panes' ? (
              <PaneStrip session={session} nav={navOrRoot} />
            ) : (
              <MapView session={session} nav={navOrRoot} />
            )
          ) : (
            <NewTopic />
          )}
        </div>
      </main>
      <StatusBar />
      <SelectionPopover />
      {shortcutsOpen && <Shortcuts />}
      {settingsOpen && <SettingsModal />}
      {paletteOpen && <CommandPalette />}
    </div>
  );
}

function useGlobalShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      // Shortcuts that work everywhere, even while typing.
      if (mod && (key === '\\' || key === 'b') && !e.shiftKey) {
        e.preventDefault();
        actions.toggleSidebar();
        return;
      }
      if (mod && key === ',') {
        e.preventDefault();
        aiActions.openSettings();
        return;
      }
      if ((mod && e.shiftKey && key === 'p') || e.key === 'F1') {
        e.preventDefault();
        uiActions.openPalette('>');
        return;
      }
      if (mod && !e.shiftKey && (key === 'k' || key === 'p')) {
        e.preventDefault();
        if (getUi().palette.open) uiActions.closePalette();
        else uiActions.openPalette('');
        return;
      }

      const t = e.target;
      if (t instanceof Element && t.closest('input, textarea, [contenteditable="true"]')) return;
      if (mod || e.altKey) return;
      if (window.getSelection()?.isCollapsed === false) return; // the selection popover owns the keyboard
      if (getUi().palette.open || getUi().shortcutsOpen) return;
      const s = getState();
      const sid = s.activeSessionId;
      if (e.key === '?') return uiActions.showShortcuts(!getUi().shortcutsOpen);
      if (!sid || !s.sessions[sid]) return;
      const nav = navOf(s, sid);
      switch (e.key) {
        case 'ArrowLeft':
        case '[':
          e.preventDefault();
          actions.focusRelative(sid, -1);
          break;
        case 'ArrowRight':
        case ']':
          e.preventDefault();
          actions.focusRelative(sid, 1);
          break;
        case 'u':
          actions.toggleUnderstood(sid, nav.path[nav.focus]);
          break;
        case 'm':
          actions.setView(s.view === 'map' ? 'panes' : 'map');
          break;
        case '/':
          e.preventDefault();
          focusComposer(nav.focus);
          break;
        case 'x':
          if (nav.focus > 0) actions.closePane(sid, nav.focus);
          break;
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
