import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Session } from '../types';
import { clamp, depthColor } from '../lib/tree';
import type { StripLayout } from './PaneStrip';

interface Wire {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  /** The source phrase is scrolled out of view in the parent pane. */
  offscreen: 'above' | 'below' | null;
  mark?: { x: number; y: number; h: number };
}

/**
 * Draws a line from the highlighted phrase in a parent pane to the child pane
 * it opened, so you can always see where a branch came from.
 */
export function Connectors({
  containerRef,
  path,
  layout,
  session,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  path: string[];
  layout: StripLayout;
  session: Session;
}) {
  const [wires, setWires] = useState<Wire[]>([]);
  const [settling, setSettling] = useState(false);
  const compute = useRef<() => void>(() => {});
  const schedule = useRef<() => void>(() => {});

  compute.current = () => {
    const root = containerRef.current;
    if (!root) return;
    const base = root.getBoundingClientRect();
    const out: Wire[] = [];
    for (let i = 0; i < path.length - 1; i++) {
      if (!layout.slots[i]?.full || !layout.slots[i + 1]?.full) continue;
      const childId = path[i + 1];
      const a = root.querySelector<HTMLElement>(`[data-pane-index="${i}"]`);
      const b = root.querySelector<HTMLElement>(`[data-pane-index="${i + 1}"]`);
      const body = a?.querySelector<HTMLElement>('.pane-body');
      const target = b?.querySelector<HTMLElement>('.pane-from');
      const anchor =
        a?.querySelector<HTMLElement>(`[data-anchor-node="${childId}"]`) ??
        a?.querySelector<HTMLElement>(`[data-chip-node="${childId}"]`);
      if (!a || !b || !body || !target || !anchor) continue;

      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const rBody = body.getBoundingClientRect();
      const rTarget = target.getBoundingClientRect();
      const rects = anchor.getClientRects();
      const r = rects.length ? rects[rects.length - 1] : anchor.getBoundingClientRect();
      const mid = r.top + r.height / 2;
      const offscreen = mid < rBody.top + 6 ? 'above' : mid > rBody.bottom - 6 ? 'below' : null;

      out.push({
        key: childId,
        x1: ra.right - base.left,
        y1: clamp(mid, rBody.top + 6, rBody.bottom - 6) - base.top,
        x2: rb.left - base.left,
        y2: rTarget.top + rTarget.height / 2 - base.top,
        color: depthColor(i + 1),
        offscreen,
        mark: offscreen ? undefined : { x: ra.right - base.left - 5, y: r.top - base.top, h: r.height },
      });
    }
    setWires((prev) => (JSON.stringify(prev) === JSON.stringify(out) ? prev : out));
  };

  // Recompute on any scroll inside the strip and on resize.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    let raf = 0;
    schedule.current = () => {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          compute.current();
        });
    };
    const onEvent = () => schedule.current();
    root.addEventListener('scroll', onEvent, true);
    window.addEventListener('resize', onEvent);
    return () => {
      root.removeEventListener('scroll', onEvent, true);
      window.removeEventListener('resize', onEvent);
      cancelAnimationFrame(raf);
    };
  }, [containerRef]);

  // While panes slide into place, hide the lines and keep tracking; fade them back in once settled.
  const layoutKey = `${path.join('/')}|${layout.slots.map((s) => `${Math.round(s.left)}:${Math.round(s.width)}`).join(',')}`;
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    setSettling(true);
    const tick = () => {
      compute.current();
      if (performance.now() - t0 < 460) raf = requestAnimationFrame(tick);
      else setSettling(false);
    };
    raf = requestAnimationFrame(tick);
    const done = window.setTimeout(() => {
      compute.current();
      setSettling(false);
    }, 520); // in case rAF is throttled (background tab)
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(done);
    };
  }, [layoutKey]);

  // Content changes (streaming answers, new branches) can move anchors.
  useEffect(() => schedule.current(), [session]);

  return (
    <svg className={`connectors${settling ? ' is-settling' : ''}`} aria-hidden>
      {wires.map((w) => {
        const dx = (w.x2 - w.x1) * 0.55;
        return (
          <g key={w.key} style={{ color: w.color }}>
            {w.mark && <rect x={w.mark.x} y={w.mark.y} width={3} height={w.mark.h} rx={1.5} fill="currentColor" />}
            <path
              d={`M ${w.x1} ${w.y1} C ${w.x1 + dx} ${w.y1}, ${w.x2 - dx} ${w.y2}, ${w.x2} ${w.y2}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray={w.offscreen ? '2 5' : undefined}
              opacity={w.offscreen ? 0.55 : 0.85}
            />
            <circle
              cx={w.x1}
              cy={w.y1}
              r={w.offscreen ? 3 : 4}
              style={{ fill: w.offscreen ? 'var(--panel)' : 'currentColor' }}
              stroke="currentColor"
              strokeWidth={1.5}
            />
            <circle cx={w.x2} cy={w.y2} r={4} fill="currentColor" />
          </g>
        );
      })}
    </svg>
  );
}
