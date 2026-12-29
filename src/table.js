/** The public class. It owns the data and the state, and connects the parts; the work is done in core/ and ui/. */
import { toCSV } from './core/csv.js';
import { missingKeys } from './core/column.js';
import { filterRows, publicFilter } from './core/filter.js';
import { createMemory } from './core/memory.js';
import { Storage } from './core/storage.js';
import { parseState, STATE_FIELDS } from './core/state.js';
import { clone, fail, memo, warn } from './core/util.js';
import { textOf } from './core/value.js';
import { createColumns, createView } from './core/view.js';
import { createTranslator, languageTag, matchLocale } from './i18n.js';
import { initialState, readColumns, readFeatures, readRows } from './options.js';
import { createCell } from './ui/cell.js';
import { openColumnsDialog } from './ui/columns-dialog.js';
import { h } from './ui/dom.js';
import { download } from './ui/download.js';
import { openFilterPopup } from './ui/filter-popup.js';
import { Grid } from './ui/grid.js';
import { Menu } from './ui/menu.js';
import { Pager } from './ui/pager.js';
import { openRulesDialog } from './ui/rules-dialog.js';
import { menuItems } from './ui/table-menu.js';

/** The table in each container, so that a second one in the same place replaces the first. */
const tables = new WeakMap();

/** A change of these shows other rows, so the view starts again at the top of the first page. */
const NEW_ROWS = ['sort', 'filters', 'pageSize'];

const NEXT_DIRECTION = { asc: 'desc', desc: null };

function findContainer(target) {
  const element = typeof target === 'string' && target ? document.querySelector(target) : target;
  return element instanceof Element ? element : fail(`the container must be an element, or a CSS selector that finds one (got ${JSON.stringify(target)}).`);
}

/** Without a `tableId`, a table is known by its page and its place there: the id of the container, or the way to it from the nearest id. */
function placeOf(element) {
  if (!element.id && !element.isConnected) return null;
  const path = [];
  // An id is unique only in its own tree: from there it goes on with the host of a shadow tree.
  for (let at = element; at; at = (!at.id && at.parentElement) || at.getRootNode().host) {
    path.unshift(at.id || [...(at.parentNode?.children ?? [])].indexOf(at));
  }
  return `${location.pathname}#${path.join('.')}`;
}

export class ExceLikeTable {
  #container;
  #features;
  #options;
  #storage;
  #memory;
  #rows;
  #definitions;
  /** The state is what the options say, then what was saved earlier, then what has changed since. */
  #initial;
  #saved = null;
  #changes = {};
  #page = 1;
  #loading;
  /** The settings on their way, if the storage takes its time. */
  #restoring = null;
  #isDestroyed = false;
  #popup = null;
  #root;
  #menu = null;
  #grid;
  #pager;
  #resolve = createColumns();
  #view = createView();
  #restore = memo((saved, columns, initial) => (saved ? this.#memory.restore(saved, columns, initial) : {}));
  #merge = memo((initial, restored, changes) => ({ ...initial, ...restored, ...changes }));
  #translator = memo(createTranslator);
  #cellsFor = memo((columns, locale, asHTML) => new Map(columns.map((column) => [column.key, createCell(column, { locale, asHTML })])));

  /**
   * @param {string|Element} container CSS selector or element
   * @param {object} [options] see the README; everything has a default
   */
  constructor(container, options = {}) {
    this.#container = findContainer(container);
    this.#options = options ?? {};
    this.#features = readFeatures(this.#options);
    this.#memory = createMemory(this.#features);
    this.#rows = readRows(this.#options.data);
    this.#definitions = readColumns(this.#options.columns);
    this.#initial = initialState(this.#options, this.#definitions);
    this.#page = Math.max(1, Math.floor(Number(this.#options.pagination?.current)) || 1);
    this.#loading = Boolean(this.#options.loading);
    tables.get(this.#container)?.destroy();
    tables.set(this.#container, this);
    const { tableId } = this.#options;
    this.#storage = new Storage(tableId ?? placeOf(this.#container), this.#features.storageAdapter, tableId ?? this.#container.id);
    this.#warnUnknownColumns(this.#initial);
    this.#warnMissingKeys();
    this.#build();
    /** Resolves when saved settings have been applied (at once with localStorage). */
    this.ready = this.#start();
  }

  // ---- data ----

  /** A deep copy of all rows. */
  getData() {
    return clone(this.#rows);
  }

  /** A deep copy of the rows that pass the filters, in the order shown, from all pages. */
  getFilteredData() {
    return clone(this.#current.sorted);
  }

  setData(data) {
    this.#rows = readRows(data);
    this.#warnMissingKeys();
    this.#render();
  }

  updateData(data) {
    this.setData(data);
  }

  /** Other columns for the same table. Sorting, filters and widths of columns that stay are kept. */
  setColumns(columns) {
    this.#definitions = readColumns(columns);
    const { pinned, hidden } = initialState({}, this.#definitions);
    this.#initial = { ...this.#initial, pinned, hidden };
    this.#warnMissingKeys();
    this.#render();
  }

  // ---- state ----

  /** Everything a person can change, as plain data that setState() takes back. */
  getState() {
    const state = this.#state;
    return { ...clone(state), widths: { ...state.widths }, filters: this.getFilters(), page: this.#current.page };
  }

  /** Change any part of the state, for example `{ sort: { column: 'age', direction: 'desc' } }`. */
  setState(changes = {}) {
    this.#change(changes);
    this.#warnUnknownColumns(changes);
  }

  getFilters() {
    return Object.fromEntries(Object.entries(this.#state.filters).map(([key, filter]) => [key, publicFilter(clone(filter))]));
  }

  /** Replace all filters: `{ city: ['Tokyo'], price: { min: 100 }, day: { from: '2026-04-01' } }`. */
  setFilters(filters) {
    this.setState({ filters: filters ?? {} });
  }

  clearFilters() {
    this.setFilters({});
  }

  clearAllFilters() {
    this.clearFilters();
  }

  /** @param {'asc'|'desc'|null} [direction] null: back to the order of the data */
  sort(column, direction = 'asc') {
    this.setState({ sort: direction && column ? { column, direction } : null });
  }

  getRules() {
    return clone(this.#state.rules);
  }

  setRules(rules) {
    this.setState({ rules });
  }

  setFontSize(fontSize) {
    this.setState({ fontSize });
  }

  setCellPadding(cellPadding) {
    this.setState({ cellPadding });
  }

  setLanguage(locale) {
    this.setState({ locale });
  }

  applyTheme(theme) {
    this.setState({ theme });
  }

  setLoading(loading) {
    this.#loading = Boolean(loading);
    this.#render();
  }

  // ---- saved settings ----

  /** Save now, also with `persistSettings: false`. Resolves to false if it could not be saved. */
  async saveSettings() {
    if (this.#restoring) await this.#restoring;
    return this.#storage.save(this.#remembered);
  }

  /** Return to what was saved. Resolves to false if there is nothing. What changes in the meantime stays. */
  async loadSettings() {
    const before = this.#changes;
    const found = await this.#storage.load();
    if (this.#isDestroyed) return false;
    const isNew = (name) => this.#changes[name] !== before[name];
    if (found) {
      const remembered = this.#remembered;
      this.#changes = Object.fromEntries(Object.entries(this.#changes).filter(([name]) => isNew(name) || !(name in remembered)));
      this.#saved = found;
      this.#render();
    }
    if (Object.keys(this.#changes).some(isNew)) this.#save();
    return Boolean(found);
  }

  /** Forget what was saved and show the table as the options describe it. */
  async clearSettings() {
    this.#restoring = null;
    this.#saved = null;
    this.#changes = {};
    this.#page = 1;
    this.#render();
    const removed = this.#storage.remove();
    if (!this.#isDestroyed) this.#features.onChange(this.getState(), [...STATE_FIELDS, 'page']);
    return removed;
  }

  // ---- windows and output ----

  showColumnSettings() {
    if (this.#isDestroyed) return;
    const { hidden, pinned } = this.#state;
    openColumnsDialog({ root: this.#root, columns: this.#columns, hidden, pinned, t: this.#t, onApply: (changes) => this.#change(changes) });
  }

  showConditionalFormatting() {
    if (this.#isDestroyed) return;
    openRulesDialog({ root: this.#root, columns: this.#columns, t: this.#t, getRules: () => this.#state.rules, onChange: (rules) => this.#change({ rules }) });
  }

  /**
   * The rows that pass the filters, in the order shown, from all pages, as CSV text.
   * @param {{filename?: string, download?: boolean, bom?: boolean}} [options] `bom` lets Excel recognise the encoding of the file
   */
  exportCSV({ filename = `${this.#options.tableId ?? (this.#container.id || 'table')}.csv`, download: isDownload = true, bom = true } = {}) {
    const { visible, sorted } = this.#current;
    const columns = visible.filter(({ inCSV }) => inCSV);
    const cells = columns.map(({ key }) => this.#cells.get(key));
    const csv = toCSV([columns.map(({ title }) => title), ...sorted.map((row) => cells.map((cell) => cell.csv(row)))]);
    if (isDownload && !this.#isDestroyed) download(filename, `${bom ? '\uFEFF' : ''}${csv}`, 'text/csv;charset=utf-8');
    return csv;
  }

  /** Remove the table. Calling anything afterwards does no harm. */
  destroy() {
    if (this.#isDestroyed) return;
    this.#isDestroyed = true;
    this.#popup?.close({ refocus: false });
    this.#menu?.close();
    this.#grid.destroy();
    this.#root.remove();
    if (tables.get(this.#container) === this) tables.delete(this.#container);
  }

  // ---- inside ----

  get #columns() {
    return this.#resolve(this.#rows, this.#definitions, this.#features.defaults);
  }

  /** What each column shows, by key. */
  get #cells() {
    return this.#cellsFor(this.#columns, this.#state.locale, this.#features.asHTML);
  }

  get #restored() {
    return this.#restore(this.#saved, this.#columns, this.#initial);
  }

  get #state() {
    return this.#merge(this.#initial, this.#restored, this.#changes);
  }

  /** What belongs in the storage now. */
  get #remembered() {
    return this.#memory.keep({ ...this.#restored, ...this.#changes }, this.#columns);
  }

  get #t() {
    return this.#translator(this.#state.locale, this.#features.messages);
  }

  get #current() {
    return this.#view({ rows: this.#rows, columns: this.#columns, cells: this.#cells, state: this.#state, page: this.#page, paged: Boolean(this.#features.paging) });
  }

  #change({ page, ...changes }) {
    const parsed = parseState(changes);
    if (parsed.locale) parsed.locale = matchLocale(parsed.locale, this.#features.messages) ?? fail(`no texts for the language ${JSON.stringify(parsed.locale)}. Add them with i18nMessages.`);
    const names = Object.keys(parsed);
    const isSaved = names.length > 0;
    this.#changes = { ...this.#changes, ...parsed };
    const before = this.#page;
    if (names.some((name) => NEW_ROWS.includes(name))) this.#page = 1;
    if (page !== undefined) this.#page = Math.max(1, Math.floor(Number(page)) || 1);
    this.#render();
    if (this.#page !== before) names.push('page');
    if (names.some((name) => name === 'page' || NEW_ROWS.includes(name))) this.#grid.scrollToTop();
    if (!names.length || this.#isDestroyed) return;
    if (isSaved) this.#save();
    this.#features.onChange(this.getState(), names);
  }

  /** Save by itself after a change, but never over settings that have not arrived or could not be read. */
  #save() {
    if (this.#features.persist && !this.#storage.isUnread) this.saveSettings();
  }

  /** A column that does not exist would silently do nothing. Before there is data, the columns may still be unknown. */
  #warnUnknownColumns({ sort, filters, rules }) {
    const columns = this.#columns.map(({ key }) => key);
    if (!columns.length || this.#isDestroyed) return;
    const check = (name, keys) => {
      const unknown = keys.find((key) => !columns.includes(String(key)));
      if (unknown !== undefined) warn(`${name}: there is no column "${unknown}". The columns are ${columns.join(', ')}.`);
    };
    check('sort', sort ? [sort.column] : []);
    check('filters', Object.keys(filters ?? {}));
    check('rules', Array.isArray(rules) ? rules.map((rule) => rule?.condition?.column ?? rule?.column) : []);
  }

  #build() {
    const { menu, paging, bordered, maxHeight, messages } = this.#features;
    this.#root = h('div', { class: `excelike${bordered ? ' is-bordered' : ''}` });
    if (menu.length) {
      this.#menu = new Menu({ root: this.#root, label: this.#t('menu.label'), items: () => menuItems({ ids: menu, table: this, state: this.#state, columns: this.#columns, root: this.#root, messages, t: this.#t }) });
      this.#root.append(this.#menu.el);
    }
    this.#grid = new Grid({
      sort: (key) => this.#sortNext(key),
      filter: (column, button) => this.#openFilter(column, button),
      resize: (widths) => this.#change({ widths: { ...this.#state.widths, ...widths } }),
    });
    this.#pager = new Pager({ hasPages: Boolean(paging), onPage: (page) => this.setState({ page }), onPageSize: (pageSize) => this.setState({ pageSize }) });
    this.#root.append(this.#grid.el, this.#pager.el);
    if (maxHeight) this.#root.style.setProperty('--excelike-max-height', maxHeight);
    this.#container.append(this.#root);
  }

  /** Looks a moment later, because applications often replace the columns and the data one after the other. */
  #warnMissingKeys() {
    queueMicrotask(() => {
      if (!this.#definitions || !this.#rows.length) return;
      for (const key of missingKeys(this.#definitions, this.#rows)) warn(`column "${key}": no row has a value under this name.`);
    });
  }

  #start() {
    const found = this.#features.persist ? this.#storage.load() : null;
    if (typeof found?.then !== 'function') {
      this.#saved = found;
      this.#render();
      return Promise.resolve(this);
    }
    const restoring = found.then((saved) => {
      // A reset in the meantime has made them useless.
      if (this.#restoring !== restoring) return this;
      this.#restoring = null;
      this.#saved = saved;
      this.#render();
      if (Object.keys(this.#changes).length) this.#save();
      return this;
    });
    this.#restoring = restoring;
    this.#render();
    return restoring;
  }

  #render() {
    if (this.#isDestroyed) return;
    const state = this.#state;
    const { fontSize, cellPadding, wrapText, theme, locale, pageSize, filters, sort, pinned, widths } = state;
    const { visible, paint, sorted, page, pages, pageRows } = this.#current;
    const { rowKey, fillWidth, paging } = this.#features;
    const t = this.#t;
    const loading = this.#loading || Boolean(this.#restoring);
    // The page asked for stays, until there are rows and settings to show it.
    if (this.#rows.length && !this.#restoring) this.#page = page;
    Object.assign(this.#root.dataset, { theme, fontSize, cellPadding });
    this.#root.lang = languageTag(locale) ?? '';
    this.#root.classList.toggle('is-wrapped', wrapText);
    if (this.#menu) this.#menu.label = t('menu.label');
    this.#grid.render({
      columns: visible, cells: this.#cells, rows: this.#restoring ? [] : pageRows, rowKey, paint, pinned, sort, filters, widths, fill: fillWidth,
      isFiltered: sorted.length < this.#rows.length, loading, label: t('table.label'), t,
    });
    if (this.#popup && !this.#popup.button.isConnected) this.#popup.close({ refocus: false });
    this.#pager.render({ total: sorted.length, all: this.#rows.length, page, pages, pageSize, options: paging }, t);
  }

  /** Ascending, descending, then the order of the data. */
  #sortNext(key) {
    const { sort } = this.#state;
    this.sort(key, sort?.column === key ? NEXT_DIRECTION[sort.direction] : 'asc');
  }

  #openFilter(column, button) {
    const isOpen = this.#popup?.button === button;
    this.#popup?.close();
    if (isOpen) return;
    const { sort, filters, locale } = this.#state;
    const { collator } = this.#current;
    const t = this.#t;
    const cell = this.#cells.get(column.key);
    this.#popup = openFilterPopup({
      root: this.#root, button, column, t, locale, collator,
      allRows: this.#rows,
      filter: filters[column.key] ?? null,
      rows: filterRows(this.#rows, this.#columns, filters, column.key),
      direction: sort?.column === column.key ? sort.direction : null,
      labelOf: ({ key, value, row }) => (key === null ? t('value.blank') : (row && cell.text(row)) || textOf(value)),
      onApply: (filter) => this.#change({ filters: { ...this.#state.filters, [column.key]: filter } }),
      onSort: (direction) => this.sort(column.key, direction),
      onClose: () => { this.#popup = null; },
    });
  }
}
