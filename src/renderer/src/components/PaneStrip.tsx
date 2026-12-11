import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { NavState, Session } from '../types';
import { actions } from '../store';
import { clamp } from '../lib/tree';
import { ensureAnchorVisible } from '../lib/dom';
import { Pane, type PaneSlot } from './Pane';
import { Connectors } from './Connectors';

/*
 * Layout: the open threads sit side by side. As many as fit are fully expanded
 * (up to 3), always including the focused one and preferring its ancestors;
 * the rest fold into narrow spines on either side that you can click to expand.
 */
const SPINE = 36;
const GAP_FULL = 26; // room for the connector between two expanded panes
const GAP_SPINE = 6;
const PANE_MIN = 380;
const PANE_MAX = 760;
const MAX_COLS = 3;

export interface StripLayout {
  slots: PaneSlot[];
  start: number;
  cols: number;
  paneWidth: number;
}

function computeLayout(n: number, focus: number, storedStart: number, width: number): StripLayout {
  const isFull = (i: number, start: number, cols: number) => i >= start && i < start + cols;
  const measure = (cols: number, start: number, paneW: number) => {
    let x = 0;
    for (let i = 0; i < n; i++) {
      const full = isFull(i, start, cols);
      x += full ? paneW : SPINE;
      if (i < n - 1) x += full && isFull(i + 1, start, cols) ? GAP_FULL : GAP_SPINE;
    }
    return x;
  };
  // Keep the stored window if the focused pane is inside it; otherwise shift it minimally.
  const startFor = (cols: number) => clamp(clamp(storedStart, focus - cols + 1, focus), 0, n - cols);

  let cols = Math.min(n, MAX_COLS);
  while (cols > 1 && measure(cols, startFor(cols), PANE_MIN) > width) cols--;
  const start = startFor(cols);
  const fixed = measure(cols, start, 0);
  const paneWidth = Math.max(340, Math.min(PANE_MAX, (width - fixed) / cols));
  let x = Math.max(0, (width - fixed - cols * paneWidth) / 2);

  const slots: PaneSlot[] = [];
  for (let i = 0; i < n; i++) {
    const full = isFull(i, start, cols);
    const w = full ? paneWidth : SPINE;
    slots.push({ left: x, width: w, full });
    x += w + (full && isFull(i + 1, start, cols) ? GAP_FULL : GAP_SPINE);
  }
  return { slots, start, cols, paneWidth };
}

export function PaneStrip({ session, nav }: { session: Session; nav: NavState }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(() => Math.max(600, window.innerWidth - 320));

  useLayoutEffect(() => {
    const el = ref.current!;
    const update = () => setWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = nav.path.length;
  const focus = clamp(nav.focus, 0, n - 1);
  const layout = useMemo(() => computeLayout(n, focus, nav.start, width), [n, focus, nav.start, width]);

  // Remember where the window settled so clicking inside a visible pane never shifts it.
  useEffect(() => {
    if (layout.start !== nav.start) actions.setWindowStart(session.id, layout.start);
  }, [layout.start, nav.start, session.id]);

  // After the panes move, make sure each open child's source phrase is on screen in its parent.
  const pathKey = nav.path.join('/');
  useEffect(() => {
    const t = window.setTimeout(() => {
      for (let i = 0; i < n - 1; i++)
        if (layout.slots[i]?.full && layout.slots[i + 1]?.full) ensureAnchorVisible(i, nav.path[i + 1]);
    }, 80);
    return () => window.clearTimeout(t);
  }, [pathKey, layout.start, layout.cols]);

  return (
    <div className="strip" ref={ref}>
      {nav.path.map((id, i) => {
        const node = session.nodes[id];
        if (!node) return null;
        return (
          <Pane
            key={id}
            session={session}
            node={node}
            index={i}
            slot={layout.slots[i]}
            paneWidth={layout.paneWidth}
            focused={i === focus}
            parentVisible={i > 0 && layout.slots[i - 1].full}
            activeChildId={nav.path[i + 1]}
          />
        );
      })}
      <Connectors containerRef={ref} path={nav.path} layout={layout} session={session} />
    </div>
  );
}
