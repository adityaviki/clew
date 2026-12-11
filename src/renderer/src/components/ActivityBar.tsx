import { useEffect, useRef, useState, type ReactNode } from 'react';
import { actions, useStore } from '../store';
import { aiActions } from '../ai/settings';
import { uiActions, useUi, type ThemePref } from '../ui';
import { cls } from '../lib/tree';
import { IconCheck, IconCommand, IconExplorer, IconGear, IconKeyboard, IconSearch, IconSpark, IconTheme } from './icons';

/** The narrow icon column on the far left: views on top, settings at the bottom. */
export function ActivityBar() {
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const paletteOpen = useUi((s) => s.palette.open);

  return (
    <nav className="activitybar" aria-label="Views">
      <ActivityButton label="Topics and questions (Ctrl+B)" active={sidebarOpen} onClick={actions.toggleSidebar}>
        <IconExplorer size={22} strokeWidth={1.6} />
      </ActivityButton>
      <ActivityButton label="Search questions (Ctrl+P)" active={paletteOpen} onClick={() => uiActions.openPalette('')}>
        <IconSearch size={21} strokeWidth={1.7} />
      </ActivityButton>
      <div className="activitybar-spacer" />
      <GearMenu />
    </nav>
  );
}

function ActivityButton({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className={cls('activity-btn', active && 'is-active')} onClick={onClick} title={label} aria-label={label} aria-pressed={active}>
      {children}
    </button>
  );
}

const THEMES: { id: ThemePref; label: string }[] = [
  { id: 'system', label: 'Match system' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

function GearMenu() {
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const theme = useUi((s) => s.theme);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) setConfirmReset(false);
  }, [open]);

  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <div className="gear-wrap" ref={ref}>
      <ActivityButton label="Settings and more" active={open} onClick={() => setOpen((o) => !o)}>
        <IconGear size={21} strokeWidth={1.6} />
      </ActivityButton>
      {open && (
        <div className="menu gear-menu" role="menu">
          <MenuItem icon={<IconCommand size={14} />} label="Command palette" keys="Ctrl+Shift+P" onClick={run(() => uiActions.openPalette('>'))} />
          <MenuItem icon={<IconSpark size={14} />} label="AI provider and model" keys="Ctrl+," onClick={run(aiActions.openSettings)} />
          <MenuItem icon={<IconKeyboard size={14} />} label="Keyboard shortcuts" keys="?" onClick={run(() => uiActions.showShortcuts())} />
          <div className="menu-sep" />
          <div className="menu-label">
            <IconTheme size={12} /> Color theme
          </div>
          {THEMES.map((t) => (
            <MenuItem
              key={t.id}
              icon={theme === t.id ? <IconCheck size={14} /> : <span className="menu-icon-gap" />}
              label={t.label}
              onClick={() => uiActions.setTheme(t.id)}
            />
          ))}
          <div className="menu-sep" />
          <button
            className={cls('menu-item is-danger', confirmReset && 'is-confirm')}
            onClick={() => (confirmReset ? run(actions.resetDemo)() : setConfirmReset(true))}
          >
            <span className="menu-icon-gap" />
            <span className="menu-item-label">{confirmReset ? 'Erase all topics? Click again' : 'Reset to demo topics…'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon, label, keys, onClick }: { icon: ReactNode; label: string; keys?: string; onClick: () => void }) {
  return (
    <button className="menu-item" role="menuitem" onClick={onClick}>
      {icon}
      <span className="menu-item-label">{label}</span>
      {keys && <span className="menu-keys">{keys}</span>}
    </button>
  );
}
