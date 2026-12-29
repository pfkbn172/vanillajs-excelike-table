/** Dragging the right edge of a column. Only that column changes; Escape puts it back. */
import { MIN_WIDTH } from '../core/column.js';

const KEY_STEP = 10;
const CLICK_TOLERANCE = 3;

/**
 * Listen on the header for its handles (`[data-resize]`).
 * @param {HTMLElement} head
 * @param {object} on
 * @param {(key: string) => number} on.widthOf
 * @param {(key: string, width: number) => void} on.preview while dragging
 * @param {() => void} on.cancel
 * @param {(key: string, width: number) => void} on.commit
 * @param {(key: string) => void} on.fit as wide as the content
 */
export function listenToResize(head, { widthOf, preview, cancel, commit, fit }) {
  const handleOf = (event) => event.target.closest('[data-resize]');
  const isRightToLeft = () => getComputedStyle(head).direction === 'rtl';
  let hasMoved = false;

  head.addEventListener('pointerdown', (event) => {
    const handle = handleOf(event);
    if (!handle || event.button !== 0) return;
    const key = handle.dataset.resize;
    const start = widthOf(key);
    const sign = isRightToLeft() ? -1 : 1;
    const drag = new AbortController();
    const { signal } = drag;
    let width = start;
    hasMoved = false;
    event.preventDefault();
    handle.focus({ preventScroll: true });
    handle.setPointerCapture?.(event.pointerId);
    handle.classList.add('is-dragging');

    const finish = (result) => {
      if (signal.aborted) return;
      drag.abort();
      handle.classList.remove('is-dragging');
      if (result !== start) commit(key, result);
      else cancel();
    };
    addEventListener('pointermove', (move) => {
      if (move.pointerId !== event.pointerId) return;
      // The button was let go where the page could not see it, for example over another window.
      if (!move.buttons) finish(width);
      if (signal.aborted) return;
      hasMoved ||= Math.abs(move.clientX - event.clientX) >= CLICK_TOLERANCE;
      if (!hasMoved) return;
      width = Math.max(MIN_WIDTH, Math.round(start + sign * (move.clientX - event.clientX)));
      preview(key, width);
    }, { signal });
    addEventListener('pointerup', (up) => { if (up.pointerId === event.pointerId) finish(width); }, { signal });
    addEventListener('pointercancel', () => finish(start), { signal });
    addEventListener('keydown', (press) => {
      if (press.key !== 'Escape') return;
      press.preventDefault();
      press.stopPropagation();
      finish(start);
    }, { capture: true, signal });
  });

  head.addEventListener('dblclick', (event) => {
    const handle = handleOf(event);
    if (handle && !hasMoved) fit(handle.dataset.resize);
  });

  head.addEventListener('keydown', (event) => {
    const key = handleOf(event)?.dataset.resize;
    if (!key) return;
    const step = { ArrowLeft: -KEY_STEP, ArrowRight: KEY_STEP }[event.key];
    if (!step && event.key !== 'Enter') return;
    event.preventDefault();
    if (step) commit(key, Math.max(MIN_WIDTH, widthOf(key) + step * (isRightToLeft() ? -1 : 1)));
    else fit(key);
  });
}
