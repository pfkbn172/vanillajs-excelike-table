/** Which columns are shown and which stay on the left. Nothing changes until OK. */
import { button, checkbox, h } from './dom.js';
import { openDialog } from './dialog.js';

/**
 * @param {object} spec
 * @param {object[]} spec.columns all columns
 * @param {string[]} spec.hidden
 * @param {string[]} spec.pinned
 * @param {(changes: {hidden?: string[], pinned?: string[]}) => void} spec.onApply only what is different
 */
export function openColumnsDialog({ root, columns, hidden, pinned, onApply, t }) {
  const rows = columns.map(({ key, title, hideable }) => {
    const show = h('input', { type: 'checkbox', checked: !hidden.includes(key), disabled: !hideable, dataset: { show: key }, onchange: () => refresh() });
    const pin = checkbox(t('columns.pin'), { checked: pinned.includes(key), 'aria-label': `${title}: ${t('columns.pin')}`, dataset: { pin: key } });
    return { key, show, pin: pin.querySelector('input'), el: h('div', { class: 'excelike-column', dataset: { column: key } }, h('label', { class: 'excelike-check' }, show, h('span', {}, title)), pin) };
  });
  const showAll = button(t('columns.showAll'), {
    class: 'excelike-btn is-link', dataset: { role: 'show-all' },
    onclick: () => {
      for (const { show } of rows) show.checked ||= !show.disabled;
      refresh();
    },
  });
  const keysWhere = (test) => rows.filter(test).map(({ key }) => key);
  const read = () => ({ hidden: keysWhere(({ show }) => !show.checked), pinned: keysWhere(({ pin }) => pin.checked) });
  const before = read();
  const apply = () => {
    const changes = Object.entries(read()).filter(([name, keys]) => String(keys) !== String(before[name]));
    if (changes.length) onApply(Object.fromEntries(changes));
  };
  const { actions: [, ok] } = openDialog({
    root, name: 'columns', title: t('columns.title'), closeLabel: t('dialog.close'),
    body: [showAll, h('div', { class: 'excelike-column-list' }, rows.map(({ el }) => el))],
    actions: [
      { label: t('dialog.cancel') },
      { label: t('dialog.ok'), primary: true, run: apply },
    ],
  });
  /** A table without any column would leave nothing to see. */
  const refresh = () => {
    ok.disabled = !rows.some(({ show }) => show.checked);
    showAll.disabled = rows.every(({ show }) => show.checked || show.disabled);
  };
  refresh();
}
