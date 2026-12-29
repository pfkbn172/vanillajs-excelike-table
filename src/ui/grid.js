/** The table itself: header, rows and widths. It shows what it is given and reports what people do. */
import { columnWidths, MIN_WIDTH } from '../core/column.js';
import { formatStyle } from '../core/rules.js';
import { activeElement, FOCUSABLE, h, icon, iconButton } from './dom.js';
import { listenToResize } from './resize.js';

/** Pinned columns may cover this much of the view; further ones scroll, or nothing else could be seen. */
const MAX_PINNED = 0.7;

/** A word that may not fit on a sheet of paper, such as an address of a web page. */
const LONG_WORD = /[!-~]{30}/;

/** Characters a number, a date or an amount with its unit has at most. */
const SHORT_VALUE = 20;

const ARIA_SORT = { asc: 'ascending', desc: 'descending' };

const sameEntries = (a, b) => a && a.every((value, i) => Object.is(value, b[i]));

export class Grid {
  #on;
  #view = {};
  #drawn = {};
  #widths = new Map();
  #cols = new Map();
  #heads = new Map();
  #colgroup = h('colgroup');
  #headRow = h('tr');
  #body = h('tbody');
  #table = h('table', { class: 'excelike-table' }, this.#colgroup, h('thead', {}, this.#headRow), this.#body);
  #empty = h('div', { class: 'excelike-empty', role: 'status' });
  #loading = h('div', { class: 'excelike-loading', role: 'status' });
  #scroll = h('div', { class: 'excelike-scroll', role: 'region', tabindex: '0' }, this.#table, this.#empty);
  #observer = null;
  #listeners = new AbortController();
  #isDragging = false;
  /** What the pinned columns cover of the view. */
  #covered = { columns: 0, width: 0 };

  /**
   * @param {object} on
   * @param {(key: string) => void} on.sort
   * @param {(column: object, button: HTMLElement) => void} on.filter
   * @param {(widths: object) => void} on.resize width of every column shown
   */
  constructor(on) {
    this.#on = on;
    this.el = h('div', { class: 'excelike-grid' }, this.#scroll, this.#loading);
    listenToResize(this.#headRow, {
      widthOf: (key) => this.#widths.get(key),
      preview: (key, width) => {
        this.#isDragging = true;
        this.#showWidths(new Map(this.#widths).set(key, width));
      },
      cancel: () => {
        this.#isDragging = false;
        this.#layout();
      },
      commit: (key, width) => {
        this.#isDragging = false;
        on.resize(Object.fromEntries(new Map(this.#widths).set(key, width)));
      },
      fit: (key) => on.resize(Object.fromEntries(new Map(this.#widths).set(key, this.#fittingWidth(key)))),
    });
    this.#body.addEventListener('mouseover', (event) => this.#showCutOff(event.target.closest('td')));
    this.#table.addEventListener('focusin', ({ target }) => { if (target.matches(':focus-visible')) this.#uncover(target); });
    globalThis.addEventListener?.('beforeprint', () => this.#prepareForPaper(), { signal: this.#listeners.signal });
    if (globalThis.ResizeObserver) {
      this.#observer = new ResizeObserver(() => this.#layout());
      this.#observer.observe(this.#scroll);
    }
  }

  destroy() {
    this.#observer?.disconnect();
    this.#listeners.abort();
  }

  scrollToTop() {
    this.#scroll.scrollTop = 0;
  }

  /**
   * @param {object} view
   * @param {object[]} view.columns shown columns in order
   * @param {Map<string, object>} view.cells see createCell
   * @param {object[]} view.rows rows of this page
   * @param {(row) => string|undefined} view.rowKey
   * @param {Function|null} view.paint see compileRules
   * @param {string[]} view.pinned
   * @param {object|null} view.sort
   * @param {object} view.filters
   * @param {object} view.widths widths chosen by a person
   * @param {boolean} view.fill
   * @param {boolean} view.isFiltered
   * @param {boolean} view.loading
   * @param {string} view.label
   * @param {Function} view.t
   */
  render(view) {
    this.#view = view;
    const { columns, cells, rows, paint, pinned, sort, filters, loading, isFiltered, label, t } = view;
    this.#once('head', [columns, t], () => this.#buildHead());
    this.#once('marks', [columns, t, sort, filters], () => this.#markHead());
    this.#once('body', [columns, cells, rows, paint, pinned], () => this.#buildBody());
    this.#scroll.setAttribute('aria-label', label);
    this.#scroll.setAttribute('aria-busy', String(loading));
    this.#empty.hidden = rows.length > 0 || loading;
    this.#empty.textContent = this.#empty.hidden ? '' : t(isFiltered ? 'table.noMatch' : 'table.empty');
    this.#loading.hidden = !loading;
    this.#loading.textContent = loading ? t('table.loading') : '';
    this.#layout();
  }

  /** Draw a part again only when something it shows has changed. */
  #once(part, inputs, draw) {
    if (sameEntries(this.#drawn[part], inputs)) return;
    this.#drawn[part] = inputs;
    draw();
  }

  #buildHead() {
    const { columns } = this.#view;
    this.#cols = new Map(columns.map(({ key }) => [key, h('col')]));
    this.#colgroup.replaceChildren(...this.#cols.values());
    this.#replace(this.#headRow, () => {
      this.#heads = new Map(columns.map((column) => [column.key, this.#headCell(column)]));
      return [...this.#heads.values()];
    });
  }

  #headCell(column) {
    const { key, title, align, sortable, filterable, resizable } = column;
    const { t } = this.#view;
    const text = h('span', { class: 'excelike-title' }, title);
    const th = h('th', { scope: 'col', class: `is-${align}`, dataset: { column: key } }, h('div', { class: 'excelike-head' },
      sortable
        ? h('button', { class: 'excelike-sort', title, dataset: { column: key }, onclick: () => this.#on.sort(key) }, text)
        : h('span', { class: 'excelike-sort is-static', title }, text),
      filterable && iconButton('filter', t('header.filter', { column: title }), { class: 'excelike-icon-btn excelike-filter', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', dataset: { column: key }, onclick: ({ currentTarget }) => this.#on.filter(column, currentTarget) })),
    resizable && h('span', { class: 'excelike-resize', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': t('header.resize', { column: title }), 'aria-valuemin': MIN_WIDTH, title: t('header.resizeHint'), dataset: { resize: key } }));
    return th;
  }

  /** Arrow of the sorted column, funnel of the filtered ones — by shape and in words, not only by colour. */
  #markHead() {
    const { columns, sort, filters, t } = this.#view;
    for (const { key, title, sortable } of columns) {
      const th = this.#heads.get(key);
      const direction = sort?.column === key ? ARIA_SORT[sort.direction] : null;
      if (direction) th.setAttribute('aria-sort', direction);
      else th.removeAttribute('aria-sort');
      th.querySelector('.excelike-sort .excelike-icon')?.remove();
      if (direction && sortable) th.querySelector('.excelike-sort').append(icon(direction));
      const funnel = th.querySelector('.excelike-filter');
      if (!funnel) continue;
      const isActive = Boolean(filters[key]);
      const label = t(isActive ? 'header.filterActive' : 'header.filter', { column: title });
      funnel.classList.toggle('is-active', isActive);
      funnel.setAttribute('aria-label', label);
      funnel.title = label;
      funnel.replaceChildren(icon(isActive ? 'filterActive' : 'filter'));
    }
  }

  #buildBody() {
    const { columns, pinned } = this.#view;
    const pins = columns.filter(({ key }) => pinned.includes(key)).length;
    const pin = (cell, i) => {
      cell.classList.toggle('is-pinned', i < pins);
      cell.style.insetInlineStart = i < pins ? `var(--_start-${i})` : '';
      cell.style.zIndex = i < pins ? `calc(var(--_layer) + var(--_stays-${i}))` : '';
      return cell;
    };
    const blank = h('tr', {}, columns.map(({ key, align }, i) => pin(h('td', { class: `is-${align}`, dataset: { column: key } }), i)));
    [...this.#heads.values()].forEach(pin);
    this.#replace(this.#body, () => this.#bodyRows(blank));
  }

  /** @param {HTMLElement} blank a row with empty cells, to be copied */
  #bodyRows(blank) {
    const { columns, cells, rows, rowKey, paint } = this.#view;
    const fills = columns.map(({ key }) => cells.get(key).fill);
    return rows.map((row) => {
      const tr = blank.cloneNode(true);
      const id = rowKey(row);
      if (id !== undefined && id !== null) tr.dataset.rowKey = id;
      const formatOf = paint?.(row);
      let td = tr.firstChild;
      for (const fill of fills) {
        fill(td, row);
        const format = formatOf?.(td.dataset.column);
        if (format) Object.assign(td.style, formatStyle(format));
        td = td.nextSibling;
      }
      return tr;
    });
  }

  /** Put new cells in place of the old ones. A control that had the focus passes it on to its successor. */
  #replace(part, build) {
    const active = activeElement(part);
    const cell = part.contains(active) && active.closest('th, td');
    const { rowKey } = cell ? cell.parentElement.dataset : {};
    const index = cell && [...cell.querySelectorAll(FOCUSABLE)].indexOf(active);
    // Building may already move the control: a `render` can return the same element again.
    const content = document.createDocumentFragment();
    for (const element of build()) content.append(element);
    part.replaceChildren(content);
    if (!cell) return;
    // Without a key nobody can say which row is the same one, and a button of another row would do something else.
    const row = part === this.#headRow ? part : rowKey !== undefined && [...part.rows].find((tr) => tr.dataset.rowKey === rowKey);
    const successor = row && [...row.cells].find(({ dataset }) => dataset.column === cell.dataset.column)?.querySelectorAll(FOCUSABLE)[index];
    (active.isConnected ? active : successor || this.#scroll).focus({ preventScroll: true });
  }

  #layout() {
    const { columns, widths, fill } = this.#view;
    if (!columns) return;
    const next = columnWidths(columns, widths, fill, this.#scroll.clientWidth);
    // New data must not pull the edge out of the hand of a person who is dragging it.
    this.#showWidths(this.#isDragging ? new Map([...next, ...this.#widths]) : next);
  }

  #showWidths(widths) {
    this.#widths = widths;
    const { style } = this.#table;
    const { columns, pinned } = this.#view;
    const limit = this.#scroll.clientWidth * MAX_PINNED;
    let left = 0;
    this.#covered = { columns: 0, width: 0 };
    columns.forEach(({ key }, i) => {
      const width = widths.get(key);
      this.#cols.get(key).style.setProperty('--_col-width', `${width}px`);
      this.#heads.get(key).querySelector('.excelike-resize')?.setAttribute('aria-valuenow', String(width));
      if (pinned.includes(key)) {
        const stays = !limit || left + width <= limit;
        style.setProperty(`--_start-${i}`, stays ? `${left}px` : 'auto');
        style.setProperty(`--_stays-${i}`, stays ? '1' : '0');
        if (stays) this.#covered = { columns: i + 1, width: left + width };
      }
      left += width;
    });
    style.setProperty('--_table-width', `${left}px`);
    this.#table.classList.toggle('is-full', left >= this.#scroll.clientWidth);
  }

  /** As wide as the longest content on one line. The browser works it out, so it is right for any `render` too. */
  #fittingWidth(key) {
    const { classList } = this.#table;
    classList.add('is-measuring');
    this.#cols.get(key).style.setProperty('--_col-width', 'auto');
    const needed = Math.ceil(this.#heads.get(key).getBoundingClientRect().width);
    classList.remove('is-measuring');
    this.#showWidths(this.#widths);
    return Math.max(MIN_WIDTH, Math.min(needed, Math.max(this.#scroll.clientWidth, this.#widths.get(key))));
  }

  /** A control reached with the keyboard may lie below the header or a pinned column; for the browser it is in view there. */
  #uncover(control) {
    const cell = control.closest('th, td');
    const view = this.#scroll.getBoundingClientRect();
    const at = control.getBoundingClientRect();
    const isRightToLeft = getComputedStyle(this.#table).direction === 'rtl';
    const { columns, width } = this.#covered;
    const aside = isRightToLeft ? at.right - (view.right - width) : view.left + width - at.left;
    if (cell.cellIndex >= columns && aside > 0) this.#scroll.scrollLeft += isRightToLeft ? aside : -aside;
    const above = this.#headRow.firstChild.getBoundingClientRect().bottom - at.top;
    if (this.#body.contains(cell) && above > 0) this.#scroll.scrollTop -= above;
  }

  /** On paper numbers and words stay whole, and only what could be wider than the sheet is broken. */
  #prepareForPaper() {
    const texts = new Set(this.#view.columns.filter(({ type }) => type === 'text').map(({ key }) => key));
    for (const td of this.#body.querySelectorAll('td')) {
      const { textContent: text, classList, dataset } = td;
      classList.toggle('is-long', LONG_WORD.test(text));
      classList.toggle('is-whole', !texts.has(dataset.column) && text.length <= SHORT_VALUE);
    }
  }

  /** The whole text of a cell that is cut off appears when the mouse rests on it. */
  #showCutOff(td) {
    if (!td) return;
    if (td.scrollWidth > td.clientWidth) td.title = td.textContent;
    else td.removeAttribute('title');
  }
}
