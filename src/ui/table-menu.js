/** What the ⚙️ menu offers. Everything here is also a public method of the table. */
import { CELL_PADDINGS, FONT_SIZES, THEMES } from '../core/state.js';
import { isRecord } from '../core/util.js';
import { LOCALES } from '../i18n.js';
import { openDialog } from './dialog.js';
import { h } from './dom.js';

function languages(messages = {}) {
  const added = Object.keys(messages).filter((locale) => isRecord(messages[locale]) && !LOCALES[locale]);
  const nameOf = (locale) => {
    try {
      return new Intl.DisplayNames([locale], { type: 'language' }).of(locale);
    } catch {
      return locale;
    }
  };
  return [...Object.entries(LOCALES), ...added.map((locale) => [locale, nameOf(locale)])].map(([value, label]) => ({ value, label }));
}

function confirmReset(table, root, t) {
  openDialog({
    root, name: 'reset', title: t('reset.title'), body: [h('p', {}, t('reset.message'))], closeLabel: t('dialog.close'),
    actions: [{ label: t('dialog.cancel') }, { label: t('reset.confirm'), primary: true, run: () => { table.clearSettings(); } }],
  });
}

/**
 * @param {object} spec
 * @param {string[]} spec.ids which items, in this order
 * @param {object} spec.table
 * @param {object} spec.state
 * @param {object[]} spec.columns
 * @param {HTMLElement} spec.root
 * @param {object} [spec.messages]
 * @returns {import('./menu.js').MenuItem[]}
 */
export function menuItems({ ids, table, state, columns, root, messages, t }) {
  // A filter on a column without a funnel belongs to the application.
  const isFixed = (key) => columns.some((column) => column.key === key && !column.filterable);
  const active = Object.keys(state.filters);
  const fixed = Object.fromEntries(active.filter(isFixed).map((key) => [key, state.filters[key]]));
  const setting = (name, values, label = (value) => t(`${name}.${value}`)) => ({
    choices: values.map((value) => ({ value, label: label(value) })), current: state[name], choose: (value) => table.setState({ [name]: value }),
  });
  const items = {
    clearFilters: { run: () => table.setFilters(fixed), disabled: active.every(isFixed) },
    columns: { run: () => table.showColumnSettings() },
    rules: { run: () => table.showConditionalFormatting() },
    csv: { run: () => table.exportCSV() },
    wrapText: { current: state.wrapText, choose: (wrapText) => table.setState({ wrapText }) },
    fontSize: setting('fontSize', FONT_SIZES),
    cellPadding: setting('cellPadding', CELL_PADDINGS),
    theme: setting('theme', THEMES),
    language: { choices: languages(messages), current: state.locale, choose: (locale) => table.setLanguage(locale) },
    reset: { run: () => confirmReset(table, root, t) },
  };
  return ids.map((id) => ({ id, label: t(`menu.${id}`), ...items[id] }));
}
