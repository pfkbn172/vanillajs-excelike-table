/**
 * A small window attached to a button: the filter and the ⚙️ menu. It stays inside the screen,
 * follows its button while the page scrolls, and closes on Escape or a press outside.
 */
import { clamp } from '../core/util.js';
import { activeElement, FOCUSABLE, h } from './dom.js';

const GAP = 4;
const MARGIN = 8;

/** With less room than this above and below the button, use the whole screen height instead. */
const MIN_ROOM = 170;

const isTouch = () => Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches);

export class Popup {
  #anchor;
  #button;
  #onClose;
  #listeners = new AbortController();

  /**
   * @param {object} spec
   * @param {HTMLElement} spec.root the table; the popup is put inside it, so it works in a dialog or a shadow tree
   * @param {HTMLElement} spec.anchor placed next to this
   * @param {HTMLElement} spec.button gets the focus back; pressing it again is not "outside"
   * @param {() => void} spec.onClose called once, however it closes
   */
  constructor({ root, anchor, button, onClose, ...props }, ...children) {
    this.#anchor = anchor;
    this.#button = button;
    this.#onClose = onClose;
    this.el = h('div', { tabindex: '-1', popover: 'manual', ...props }, ...children);
    root.append(this.el);
    this.el.showPopover?.();
    button.setAttribute('aria-expanded', 'true');
    this.place();
    this.#listen();
    const first = this.el.querySelector('[autofocus]');
    (first && !isTouch() ? first : this.el).focus({ preventScroll: true });
  }

  get button() {
    return this.#button;
  }

  close({ refocus = true } = {}) {
    if (this.#listeners.signal.aborted) return;
    this.#listeners.abort();
    const hadFocus = this.el.contains(activeElement(this.el));
    this.el.remove();
    this.#button.setAttribute('aria-expanded', 'false');
    if (refocus && hadFocus) this.#button.focus({ preventScroll: true });
    this.#onClose();
  }

  /** Below the button if it fits or has more room there, otherwise above; in line with the side where text starts if it fits there, otherwise with the other. */
  place() {
    const { style } = this.el;
    style.maxHeight = '';
    const anchor = this.#anchor.getBoundingClientRect();
    const height = globalThis.visualViewport?.height ?? innerHeight;
    const width = document.documentElement.clientWidth;
    const wanted = this.el.offsetHeight;
    const below = height - anchor.bottom - GAP - MARGIN;
    const above = anchor.top - GAP - MARGIN;
    const isBelow = wanted <= below || below >= above;
    const room = Math.max(isBelow ? below : above, 0);
    const fits = room >= Math.min(wanted, MIN_ROOM);
    const size = Math.min(wanted, fits ? room : height - 2 * MARGIN);
    const top = isBelow ? anchor.bottom + GAP : anchor.top - GAP - size;
    style.maxHeight = `${size}px`;
    style.top = `${clamp(top, MARGIN, Math.max(MARGIN, height - MARGIN - size))}px`;
    const lastLeft = Math.max(MARGIN, width - MARGIN - this.el.offsetWidth);
    const atRight = anchor.right - this.el.offsetWidth;
    const isRightToLeft = getComputedStyle(this.el).direction === 'rtl';
    const left = isRightToLeft ? (atRight >= MARGIN ? atRight : anchor.left) : (anchor.left <= lastLeft ? anchor.left : atRight);
    style.left = `${clamp(left, MARGIN, lastLeft)}px`;
  }

  /** Something inside appeared while the popup was open: make room for it and show it. */
  reveal(element) {
    this.place();
    element.scrollIntoView({ block: 'nearest' });
  }

  #listen() {
    const { signal } = this.#listeners;
    const place = () => this.place();
    addEventListener('resize', place, { signal });
    globalThis.visualViewport?.addEventListener('resize', place, { signal });
    for (const [tree, inside] of this.#trees()) {
      const isOutside = (event) => !event.composedPath().some((target) => inside.includes(target));
      tree.addEventListener('scroll', (event) => { if (!event.composedPath().includes(this.el)) place(); }, { capture: true, passive: true, signal });
      tree.addEventListener('pointerdown', (event) => { if (isOutside(event)) this.close({ refocus: false }); }, { capture: true, signal });
    }
    addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }, { capture: true, signal });
    this.el.addEventListener('keydown', (event) => this.#keepFocus(event), { signal });
  }

  /**
   * The page and every shadow tree around the popup, each with what counts as inside there. Seen from
   * outside, a shadow tree is only its host, so each tree has to look for itself. A table put into a
   * slot is also moved by what scrolls around that slot.
   */
  #trees() {
    const trees = [];
    let inside = [this.el, this.#button];
    for (let at = this.el; at; at = at.assignedSlot ?? at.parentNode ?? at.host) {
      if (!(at instanceof ShadowRoot)) continue;
      trees.push([at, inside]);
      inside = [at.host];
    }
    return [...trees, [globalThis, inside]];
  }

  /** Tab goes round inside the popup. */
  #keepFocus(event) {
    if (event.key !== 'Tab') return;
    const targets = [...this.el.querySelectorAll(FOCUSABLE)].filter((element) => element.getClientRects().length);
    const active = activeElement(this.el);
    const edge = event.shiftKey ? targets[0] : targets[targets.length - 1];
    if (active !== edge && active !== this.el) return;
    if (active === this.el && !event.shiftKey) return;
    event.preventDefault();
    (event.shiftKey ? targets[targets.length - 1] : targets[0])?.focus();
  }
}
