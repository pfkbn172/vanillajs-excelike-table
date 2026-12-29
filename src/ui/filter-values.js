/** "Choose by value": the checklist of a column. Days are grouped into years and months. */
import { countValues, keyOf, listValues } from '../core/filter.js';
import { plainNumber } from '../core/value.js';
import { monthName } from '../i18n.js';
import { button, checkbox, h } from './dom.js';
import { CheckList } from './checklist.js';

const LEVELS = ['year', 'month', 'day'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "2026/1/5", "1/5", "1月5日", "2026年1月" … — any part of a day, in this order. */
const PART_OF_DAY = /^(?:(\d{4})(?:[-/.年]|$))?(?:(\d{1,2})(?:[-/.月]|$))?(?:(\d{1,2})日?)?$/;

const normalize = (text) => text.normalize('NFKC').toLowerCase().trim();

/**
 * Which values are chosen: "all except …" or "none except …". New values that arrive later follow
 * the first word, exactly as people expect from "(Select all)" minus one, or from picking one.
 */
class Selection {
  constructor(all, keys = []) {
    this.all = all;
    this.except = new Set(keys);
  }

  copy() {
    return new Selection(this.all, this.except);
  }

  has(key) {
    return this.all !== this.except.has(key);
  }

  set(keys, on) {
    for (const key of keys) {
      if (on === this.all) this.except.delete(key);
      else this.except.add(key);
    }
  }
}

/** Values that look the same are one choice, as in Excel: 1.2341 and 1.2342 in a column that shows two decimals. */
function groupByLabel(values, labelOf) {
  const nodes = new Map();
  for (const value of values) {
    const label = labelOf(value);
    const id = value.key === null ? null : label;
    const node = nodes.get(id);
    if (!node) nodes.set(id, { label, count: value.count, leaves: [value.key] });
    else {
      node.count += value.count;
      node.leaves.push(value.key);
    }
  }
  return [...nodes.values()];
}

/** Leaves (one per value) and the branches above them, in display order. */
function buildTree(values, column, { locale, labelOf }) {
  if (column.type !== 'date') return groupByLabel(values, labelOf);
  const top = [];
  const branches = new Map();
  const branch = (id, list, kind, parts, label) => {
    if (!branches.has(id)) {
      const node = { id, kind, parts, label: label(), count: 0, leaves: [], children: [], expandable: true };
      branches.set(id, node);
      list.push(node);
    }
    return branches.get(id);
  };
  for (const value of values) {
    const { key, count } = value;
    const parts = key && DAY.test(key) ? key.split('-').map(Number) : null;
    if (!parts) {
      top.push({ kind: 'value', label: labelOf(value), count, leaves: [key] });
      continue;
    }
    const [year, month, day] = parts;
    const inYear = branch(key.slice(0, 4), top, 'year', [year], () => String(year));
    const inMonth = branch(key.slice(0, 7), inYear.children, 'month', [year, month], () => monthName(month, locale));
    inMonth.children.push({ kind: 'day', label: String(day), count, leaves: [key], parts, shown: () => labelOf(value) });
    for (const node of [inYear, inMonth]) {
      node.count += count;
      node.leaves.push(key);
    }
  }
  return top;
}

/** Does a node have what a person typed? Days and numbers are found however they are written. */
function wordTest(words, { type }) {
  const isNumberAlone = /^\d+$/.test(words);
  const parts = type === 'date' && !isNumberAlone && PART_OF_DAY.exec(words)?.slice(1);
  const digits = type === 'number' && plainNumber(words);
  return ({ label, children, leaves, parts: day, shown }) => {
    if (normalize(label).includes(words)) return true;
    if (parts && day && parts.every((part, i) => part === undefined || Number(part) === day[i])) return true;
    if (children) return false;
    if (digits) return leaves.some((key) => key?.includes(digits));
    return Boolean(shown) && (leaves[0].includes(words) || (!isNumberAlone && normalize(shown()).startsWith(words)));
  };
}

/** The part of the tree that passes the test; a branch that passes keeps everything below it. */
function search(nodes, isFound) {
  return nodes.flatMap((node) => {
    if (isFound(node)) return [node];
    const children = search(node.children ?? [], isFound);
    if (!children.length) return [];
    return [{ ...node, children, count: children.reduce((sum, child) => sum + child.count, 0), leaves: children.flatMap(({ leaves }) => leaves) }];
  });
}

export class ValuesFilter {
  #context;
  #values;
  #tree;
  #found = null;
  #selection;
  #foundSelection = null;
  #expanded = new Set();
  #list;
  #all;
  #allLabel;
  #add;
  #addLabel;

  /**
   * @param {object} context
   * @param {object} context.column
   * @param {object[]} context.rows rows that pass the filters of the other columns
   * @param {object[]} context.allRows
   * @param {object|null} context.filter the filter in effect
   * @param {() => void} context.onInput
   */
  constructor(context) {
    const { column, rows, filter, t, collator } = context;
    this.#context = context;
    const listed = filter?.include ?? filter?.exclude;
    this.#selection = new Selection(!filter?.include, listed?.map((value) => keyOf(column, value)));
    this.#values = listValues(column, rows, collator);
    this.#tree = buildTree(this.#values, column, context);
    this.#list = new CheckList({
      label: column.title,
      isChecked: ({ leaves }) => this.#isChecked(leaves),
      onCheck: ({ leaves }, on) => this.#change(() => this.#active.set(leaves, on)),
      onExpand: (item) => this.#toggle(item),
      expandLabel: ({ label }) => t('filter.expand', { value: label }),
    });
    this.#all = h('input', { type: 'checkbox', onchange: () => this.#change(() => this.#selectAll(this.#all.checked)) });
    this.#allLabel = h('span', { class: 'excelike-option-text' });
    this.#addLabel = checkbox(t('filter.addResults'), { dataset: { role: 'add-results' }, onchange: () => context.onInput() });
    this.#add = this.#addLabel.querySelector('input');
    this.el = h('div', { class: 'excelike-values' },
      h('input', { class: 'excelike-input', type: 'search', placeholder: t('filter.search'), 'aria-label': t('filter.search'), autocomplete: 'off', autofocus: true, dataset: { role: 'search' }, oninput: (event) => this.#search(event.target.value) }),
      column.type === 'date' && h('div', { class: 'excelike-levels' }, LEVELS.map((level) => button(t(`filter.${level}`), { class: 'excelike-btn is-small', dataset: { expand: level }, onclick: () => this.#expandTo(level) }))),
      h('label', { class: 'excelike-option is-all' }, this.#all, this.#allLabel),
      this.#list.el,
      this.#addLabel);
    this.#showList();
  }

  /** How many rows would be shown, null while nothing can be confirmed. */
  get count() {
    const result = this.#result;
    const chosen = this.#values.filter(({ key }) => result.has(key));
    return chosen.length ? chosen.reduce((sum, { count }) => sum + count, 0) : null;
  }

  get error() {
    return '';
  }

  /** The filter for what is ticked now, or null when every value is. */
  read() {
    const { column, allRows, filter } = this.#context;
    const known = countValues(column, allRows);
    const listed = new Map((filter?.include ?? filter?.exclude)?.map((value) => [keyOf(column, value), value]));
    const result = this.#result;
    if ([...known.keys()].every((key) => result.has(key))) return null;
    return { [result.all ? 'exclude' : 'include']: [...result.except].map((key) => known.get(key)?.value ?? listed.get(key) ?? key) };
  }

  /** What OK would choose: while searching only what was found and is ticked, or that change to the choice made before. */
  get #result() {
    if (!this.#found) return this.#selection;
    const result = this.#add.checked ? this.#selection.copy() : new Selection(false);
    for (const key of this.#found.flatMap(({ leaves }) => leaves)) result.set([key], this.#foundSelection.has(key));
    return result;
  }

  get #nodes() {
    return this.#found ?? this.#tree;
  }

  get #active() {
    return this.#foundSelection ?? this.#selection;
  }

  #isChecked(keys) {
    const on = this.#active.has(keys[0]);
    return keys.every((key) => this.#active.has(key) === on) ? on : null;
  }

  #selectAll(on) {
    const selection = new Selection(on);
    if (this.#found) this.#foundSelection = selection;
    else this.#selection = selection;
  }

  /** While searching, only what was found is chosen from; emptying the box brings the earlier choice back. */
  #search(text) {
    const words = normalize(text);
    this.#found = words ? search(this.#tree, wordTest(words, this.#context.column)) : null;
    this.#foundSelection = words ? new Selection(true) : null;
    this.#showList();
    this.#context.onInput();
  }

  #change(action) {
    action();
    this.#list.refresh();
    this.#refreshAll();
    this.#context.onInput();
  }

  #refreshAll() {
    const checked = this.#nodes.length ? this.#isChecked(this.#nodes.flatMap(({ leaves }) => leaves)) : false;
    this.#all.checked = checked === true;
    this.#all.indeterminate = checked === null;
    this.#all.disabled = !this.#nodes.length;
  }

  #showList() {
    const { t } = this.#context;
    this.#list.show(this.#flatten(this.#nodes));
    this.#allLabel.textContent = this.#nodes.length ? t(this.#found ? 'filter.selectAllResults' : 'filter.selectAll') : t('filter.noResults');
    this.#addLabel.hidden = !this.#found?.length;
    this.#refreshAll();
  }

  /** Rows on screen: a branch, then its children if it is open (always while searching). */
  #flatten(nodes) {
    return nodes.flatMap((node) => {
      if (!node.children) return [node];
      const expanded = Boolean(this.#found) || this.#expanded.has(node.id);
      return [{ ...node, expanded }, ...(expanded ? this.#flatten(node.children) : [])];
    });
  }

  #toggle({ id }) {
    if (!this.#expanded.delete(id)) this.#expanded.add(id);
    this.#list.replace(this.#flatten(this.#nodes));
  }

  /** Open every branch above `level`, close the rest. */
  #expandTo(level) {
    const depth = LEVELS.indexOf(level);
    const years = this.#tree.filter(({ children }) => children);
    this.#expanded = new Set([...(depth > 0 ? years : []), ...(depth > 1 ? years.flatMap(({ children }) => children) : [])].map(({ id }) => id));
    this.#list.replace(this.#flatten(this.#nodes));
  }
}
