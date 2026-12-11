import { useMemo, type CSSProperties } from 'react';
import type { NavState, Session } from '../types';
import { actions } from '../store';
import { cls, depthColor, isStreaming } from '../lib/tree';
import { IconBranch, StatusDot } from './icons';

const CARD_W = 220;
const CARD_H = 64;
const COL_GAP = 64;
const ROW_GAP = 14;
const PAD = 32;

/** The whole topic as a tree: an overview of everything you've asked, and what's left to understand. */
export function MapView({ session, nav }: { session: Session; nav: NavState }) {
  const { pos, width, height } = useMemo(() => {
    const pos: Record<string, { x: number; y: number; depth: number }> = {};
    let leaf = 0;
    let maxDepth = 0;
    const place = (id: string, depth: number) => {
      const n = session.nodes[id];
      if (!n) return;
      maxDepth = Math.max(maxDepth, depth);
      const x = PAD + depth * (CARD_W + COL_GAP);
      const kids = n.childIds.filter((c) => session.nodes[c]);
      if (!kids.length) {
        pos[id] = { x, y: PAD + leaf++ * (CARD_H + ROW_GAP), depth };
        return;
      }
      kids.forEach((c) => place(c, depth + 1));
      pos[id] = { x, y: (pos[kids[0]].y + pos[kids[kids.length - 1]].y) / 2, depth };
    };
    place(session.rootId, 0);
    return {
      pos,
      width: PAD * 2 + (maxDepth + 1) * CARD_W + maxDepth * COL_GAP,
      height: PAD * 2 + Math.max(1, leaf) * (CARD_H + ROW_GAP) - ROW_GAP,
    };
  }, [session]);

  const onPath = new Set(nav.path);
  const focusedId = nav.path[nav.focus];

  return (
    <div className="map-scroll">
      <div className="map-hint">Click a question to open it · colored by depth · green ticks are understood</div>
      <div className="map-canvas" style={{ width, height }}>
        <svg className="map-edges" width={width} height={height} aria-hidden>
          {Object.values(session.nodes).map((n) => {
            if (!n.parentId || !pos[n.id] || !pos[n.parentId]) return null;
            const a = pos[n.parentId];
            const b = pos[n.id];
            const x1 = a.x + CARD_W;
            const y1 = a.y + CARD_H / 2;
            const x2 = b.x;
            const y2 = b.y + CARD_H / 2;
            const mid = (x1 + x2) / 2;
            const active = onPath.has(n.id) && onPath.has(n.parentId);
            return (
              <path
                key={n.id}
                d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
                fill="none"
                style={{ stroke: depthColor(b.depth) }}
                strokeWidth={active ? 2.5 : 1.5}
                opacity={active ? 0.9 : 0.4}
              />
            );
          })}
        </svg>
        {Object.values(session.nodes).map((n) => {
          const p = pos[n.id];
          if (!p) return null;
          const understood = n.status === 'understood';
          return (
            <button
              key={n.id}
              className={cls('map-card', onPath.has(n.id) && 'on-path', n.id === focusedId && 'is-focused', understood && 'is-understood')}
              style={{ left: p.x, top: p.y, width: CARD_W, height: CARD_H, '--c': depthColor(p.depth) } as CSSProperties}
              onClick={() => actions.navigateTo(session.id, n.id)}
              title={n.messages[0]?.content}
            >
              <span className="map-card-top">
                <StatusDot understood={understood} streaming={isStreaming(n)} color={depthColor(p.depth)} size={12} />
                <span className="map-card-title">{n.title}</span>
              </span>
              <span className="map-card-meta">
                {n.anchor?.quote ? `from “${n.anchor.quote}”` : n.parentId ? 'follow-up branch' : 'topic'}
                {n.childIds.length > 0 && (
                  <span className="map-card-kids">
                    <IconBranch size={11} /> {n.childIds.length}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
