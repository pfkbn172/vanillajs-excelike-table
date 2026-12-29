/**
 * The window behind the funnel, laid out like the one in Excel: sort, then choose values (or a
 * range), then OK. It works on a draft: the table changes only on OK, and only once.
 */
import { button, h, icon, isEnter } from './dom.js';
import { Popup } from './popup.js';
import { RangeFilter } from './filter-range.js';
import { ValuesFilter } from './filter-values.js';

const MODES = { values: ValuesFilter, range: RangeFilter };

const startMode = ({ hasRange, filterType }, filter) => {
  if (!hasRange) return 'values';
  if (filter) return filter.include || filter.exclude ? 'values' : 'range';
  return filterType === 'range' ? 'range' : 'values';
};

/**
 * @param {object} spec
 * @param {HTMLElement} spec.root
 * @param {HTMLElement} spec.button the funnel
 * @param {object} spec.column
 * @param {object|null} spec.filter the filter in effect
 * @param {object[]} spec.rows rows that pass the filters of the other columns
 * @param {object[]} spec.allRows
 * @param {string|null} spec.direction how this column is sorted now
 * @param {(filter: object|null) => void} spec.onApply
 * @param {(direction: string) => void} spec.onSort
 * @param {() => void} spec.onClose
 */
export function openFilterPopup({ root, button: funnel, column, filter, rows, direction, onApply, onSort, onClose, t, ...rest }) {
  let mode;
  let touched = false;
  const parts = {};

  const finish = (action) => {
    popup.close();
    action?.();
  };
  const confirm = () => {
    if (ok.disabled) return;
    finish(() => {
      const next = touched ? current().read() : null;
      if (touched && (next || filter)) onApply(next);
    });
  };
  const refresh = () => {
    const { count } = current();
    ok.disabled = count === null;
    result.textContent = count === null ? '' : t('filter.result', { count: count.toLocaleString(), total: rest.allRows.length.toLocaleString() });
  };
  const current = () => {
    parts[mode] ??= new MODES[mode]({ ...rest, column, filter, rows, t, onInput: () => { touched = true; refresh(); }, onError: (message) => popup.reveal(message) });
    return parts[mode];
  };
  const show = (next) => {
    mode = next;
    body.replaceChildren(current().el);
    for (const tab of tabs) {
      const selected = tab.dataset.mode === mode;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    refresh();
  };
  const switchTo = (next) => {
    if (next === mode) return;
    touched = true;
    show(next);
    popup.place();
  };

  const tabs = column.hasRange ? Object.keys(MODES).map((name) => h('button', { class: 'excelike-tab', role: 'tab', dataset: { mode: name }, onclick: () => switchTo(name) }, t(`filter.${name}`))) : [];
  const onTabKey = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const other = tabs.find((tab) => tab.dataset.mode !== mode);
    switchTo(other.dataset.mode);
    other.focus();
  };
  const sortButton = (name, value) => h('button', { class: 'excelike-item', dataset: { sort: value }, 'aria-pressed': String(direction === value), onclick: () => finish(() => onSort(value)) }, icon(name), t(`filter.${name}`));
  const body = h('div', { class: 'excelike-popup-body' });
  const result = h('span', { class: 'excelike-hint', role: 'status', dataset: { role: 'result' } });
  const clear = button(t('filter.clear'), { class: 'excelike-btn is-link', dataset: { role: 'clear' }, disabled: !filter, onclick: () => finish(() => onApply(null)) });
  const cancel = button(t('filter.cancel'), { dataset: { role: 'cancel' }, onclick: () => finish() });
  const ok = button(t('filter.ok'), { class: 'excelike-btn is-primary', dataset: { role: 'ok' }, onclick: confirm });

  show(startMode(column, filter));
  const popup = new Popup({
    root, button: funnel, anchor: funnel.closest('th'), onClose,
    class: 'excelike-popup excelike-filter-popup', role: 'dialog', 'aria-label': t('header.filter', { column: column.title }), dataset: { column: column.key },
  },
  h('div', { class: 'excelike-popup-head' }, h('span', { class: 'excelike-popup-title' }, column.title), result),
  h('div', { class: 'excelike-popup-main' },
    column.sortable && h('div', { class: 'excelike-popup-sort' }, sortButton('ascending', 'asc'), sortButton('descending', 'desc')),
    tabs.length > 0 && h('div', { class: 'excelike-tabs', role: 'tablist', onkeydown: onTabKey }, tabs),
    body),
  h('div', { class: 'excelike-popup-foot' }, clear, cancel, ok));

  popup.el.addEventListener('keydown', (event) => {
    if (!isEnter(event) || !event.target.matches('input')) return;
    event.preventDefault();
    confirm();
  });
  return popup;
}
