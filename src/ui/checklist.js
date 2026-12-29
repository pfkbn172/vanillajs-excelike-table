/** A list of checkboxes, possibly in levels. Only the rows in view exist, so 200,000 values open at once. */
import { h, icon } from './dom.js';

/** Up to this many rows are simply all there. */
const ALL_AT_ONCE = 200;
const OVERSCAN = 10;

/**
 * @typedef {object} Item
 * @property {string} label
 * @property {number} count
 * @property {number} level 0 for the outermost
 * @property {string} [kind] shown as data-level ("year", "month", "day")
 * @property {boolean} [expandable]
 * @property {boolean} [expanded]
 */
export class CheckList {
  #items = [];
  #shown = new Map();
  #rowHeight = 0;
  #space = h('div', { class: 'excelike-list-space' });
  #spec;

  /**
   * @param {object} spec
   * @param {(item: Item) => boolean|null} spec.isChecked null for "some of them"
   * @param {(item: Item, on: boolean) => void} spec.onCheck
   * @param {(item: Item) => void} [spec.onExpand]
   * @param {(item: Item) => string} [spec.expandLabel]
   */
  constructor(spec) {
    this.#spec = spec;
    this.el = h('div', { class: 'excelike-list', role: 'group', 'aria-label': spec.label, onscroll: () => this.#draw() }, this.#space);
  }

  show(items) {
    this.#items = items;
    this.#clear();
    this.el.scrollTop = 0;
    this.refresh();
  }

  /** Show the same rows in another state (checked, opened) without moving the list. */
  replace(items) {
    this.#items = items;
    this.#clear();
    this.refresh();
  }

  /** Bring the checkboxes in line with the selection. */
  refresh() {
    this.#draw();
    for (const [i, row] of this.#shown) this.#check(row, this.#items[i]);
  }

  #clear() {
    this.#shown.clear();
    this.#space.replaceChildren();
  }

  #range() {
    const total = this.#items.length;
    if (total <= ALL_AT_ONCE) return [0, total];
    if (!this.#rowHeight) {
      const probe = this.#row(this.#items[0]);
      this.#space.append(probe);
      this.#rowHeight = probe.offsetHeight || 28;
      probe.remove();
    }
    const first = Math.floor(this.el.scrollTop / this.#rowHeight);
    const visible = Math.ceil((this.el.clientHeight || 300) / this.#rowHeight);
    return [Math.max(0, first - OVERSCAN), Math.min(total, first + visible + OVERSCAN)];
  }

  /** Add the rows that came into view and drop those that left; rows that stay keep the focus. */
  #draw() {
    const [start, end] = this.#range();
    for (const [i, row] of this.#shown) {
      if (i >= start && i < end) continue;
      row.remove();
      this.#shown.delete(i);
    }
    let next = null;
    for (let i = end - 1; i >= start; i--) {
      let row = this.#shown.get(i);
      if (!row) {
        row = this.#row(this.#items[i]);
        this.#shown.set(i, row);
        this.#space.insertBefore(row, next);
      }
      next = row;
    }
    this.#space.style.paddingTop = `${start * this.#rowHeight}px`;
    this.#space.style.paddingBottom = `${(this.#items.length - end) * this.#rowHeight}px`;
  }

  #check(row, item) {
    const input = row.querySelector('input');
    const checked = this.#spec.isChecked(item);
    input.checked = checked !== false && checked !== null;
    input.indeterminate = checked === null;
  }

  #row(item) {
    const { onCheck, onExpand, expandLabel } = this.#spec;
    const row = h('div', { class: 'excelike-option', dataset: { level: item.kind ?? 'value' } },
      item.expandable && h('button', { class: 'excelike-expand', 'aria-expanded': String(item.expanded), 'aria-label': expandLabel(item), onclick: () => onExpand(item) }, icon('next')),
      h('label', { class: 'excelike-option-label' },
        h('input', { type: 'checkbox', onchange: (event) => onCheck(item, event.target.checked) }),
        h('span', { class: 'excelike-option-text', title: item.label }, item.label),
        h('span', { class: 'excelike-option-count' }, `(${item.count})`)));
    this.#check(row, item);
    return row;
  }
}
