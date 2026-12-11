/** DOM helpers for moving the reader's eye between a branch and where it came from. */

function anchorEl(paneIndex: number, childId: string): HTMLElement | null {
  const pane = document.querySelector(`[data-pane-index="${paneIndex}"]`);
  return (
    pane?.querySelector<HTMLElement>(`[data-anchor-node="${childId}"]`) ??
    pane?.querySelector<HTMLElement>(`[data-chip-node="${childId}"]`) ??
    null
  );
}

function scrollWithinBody(el: HTMLElement, position: number, onlyIfHidden: boolean) {
  const body = el.closest<HTMLElement>('.pane-body');
  if (!body) return;
  const br = body.getBoundingClientRect();
  const er = el.getBoundingClientRect();
  const visible = er.top >= br.top + 8 && er.bottom <= br.bottom - 8;
  if (onlyIfHidden && visible) return;
  body.scrollTo({ top: body.scrollTop + (er.top - br.top) - br.height * position, behavior: 'smooth' });
}

/** Scroll the parent pane to the phrase a branch came from, and flash it. */
export function revealAnchor(paneIndex: number, childId: string, delay = 0) {
  window.setTimeout(() => {
    const el = anchorEl(paneIndex, childId);
    if (!el) return;
    scrollWithinBody(el, 0.35, false);
    el.classList.remove('flash');
    void el.offsetWidth; // restart the animation
    el.classList.add('flash');
    window.setTimeout(() => el.classList.remove('flash'), 1500);
  }, delay);
}

/** Make sure the phrase linking to an open child is on screen, without disturbing the reader otherwise. */
export function ensureAnchorVisible(paneIndex: number, childId: string) {
  const el = anchorEl(paneIndex, childId);
  if (el) scrollWithinBody(el, 0.3, true);
}

export function focusComposer(paneIndex: number) {
  document.querySelector<HTMLTextAreaElement>(`[data-pane-index="${paneIndex}"] .composer textarea`)?.focus();
}
