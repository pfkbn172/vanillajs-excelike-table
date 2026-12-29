/** Read the options of `new ExceLikeTable(container, options)`: fill in defaults, refuse what cannot work. */
import { normalizeDefinitions } from './core/column.js';
import { CELL_PADDINGS, FONT_SIZES, STATE_FIELDS, THEMES, parseState } from './core/state.js';
import { fail, guard, isRecord, warn } from './core/util.js';
import { matchLocale, unknownTexts } from './i18n.js';

export const MENU_ITEMS = ['clearFilters', 'columns', 'rules', 'csv', 'wrapText', 'fontSize', 'cellPadding', 'theme', 'language', 'reset'];

/** What `options` may contain. */
const OPTIONS = [
  'data', 'columns', 'rowKey', 'pagination', 'sortable', 'filterable', 'resizable', 'menu', 'sort', 'filters', 'rules', 'theme', 'fontSize', 'cellPadding', 'size',
  'wrapText', 'locale', 'i18nMessages', 'bordered', 'fillWidth', 'maxHeight', 'loading', 'tableId', 'persistSettings', 'storageAdapter', 'renderCellHTML', 'onChange',
];
const PAGINATION = ['pageSize', 'showSizeChanger', 'pageSizes', 'current', 'showTotal'];

const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZES = [10, 20, 50, 100];

/** Names of version 2 for the row height. */
const SIZES = { small: 'narrow', middle: 'standard', large: 'wide' };

const positive = (value, fallback) => (Math.floor(Number(value)) >= 1 ? Math.floor(Number(value)) : fallback);

const listOf = (value, allowed, name) => {
  const unknown = value.find((item) => !allowed.includes(item));
  return unknown === undefined ? value : fail(`${name} can contain ${allowed.join(', ')} (got ${JSON.stringify(unknown)}).`);
};

const warnUnknown = (value, known, where) => {
  for (const name of Object.keys(value)) {
    if (!known.includes(name)) warn(`${where} "${name}" does not exist and has no effect.`);
  }
};

const isSwitch = (value) => value === undefined || value === null || typeof value === 'boolean';

function readPagination(value) {
  if (value === false) return null;
  if (!isSwitch(value) && !isRecord(value)) fail(`pagination must be false or an object such as { pageSize: 20 } (got ${JSON.stringify(value)}).`);
  const { showSizeChanger = true, pageSizes = PAGE_SIZES, showTotal = null, ...others } = isRecord(value) ? value : {};
  warnUnknown(others, PAGINATION, 'the pagination option');
  if (!Array.isArray(pageSizes)) fail('pagination.pageSizes must be an array of numbers.');
  return { showSizeChanger, pageSizes: pageSizes.map((size) => positive(size, DEFAULT_PAGE_SIZE)), showTotal: showTotal && guard(showTotal, () => null, 'pagination.showTotal') };
}

const readMenu = (value) => {
  if (value === false) return [];
  if (Array.isArray(value)) return listOf(value, MENU_ITEMS, 'menu');
  return isSwitch(value) ? MENU_ITEMS : fail(`menu must be true, false or an array of items (got ${JSON.stringify(value)}).`);
};

/** Rows of the table: a new array, so that a later change of the caller's array has no effect until setData(). */
export function readRows(data = []) {
  if (data === null) return [];
  if (!Array.isArray(data)) fail('data must be an array of objects.');
  const rows = data.filter(isRecord);
  return data.length && !rows.length ? fail(`data must be an array of objects (got ${JSON.stringify(data[0])} in it).`) : rows;
}

/** Columns may be omitted (or empty): then there is one per key in the data. */
export const readColumns = (columns) => (!columns || (Array.isArray(columns) && !columns.length) ? null : normalizeDefinitions(columns));

/** The state before any change. Columns say which of them start pinned or hidden. */
export function initialState(options, definitions) {
  const { locale, theme, fontSize, wrapText, pagination, sort, filters, rules } = options;
  const keysWhere = (name) => (definitions ?? []).filter((column) => column[name]).map(({ key }) => key);
  const known = matchLocale(locale, options.i18nMessages);
  if (locale && !known) warn(`locale: there are no texts for ${JSON.stringify(locale)}, so the table is in English. Add them with i18nMessages.`);
  return parseState({
    sort: sort ?? null,
    filters: filters ?? {},
    widths: {},
    pinned: keysWhere('pinned'),
    hidden: keysWhere('hidden'),
    pageSize: positive(pagination?.pageSize, DEFAULT_PAGE_SIZE),
    fontSize: fontSize ?? FONT_SIZES[2],
    cellPadding: options.cellPadding ?? SIZES[options.size] ?? CELL_PADDINGS[1],
    wrapText: wrapText ?? false,
    locale: known ?? 'en',
    theme: theme ?? THEMES[0],
    rules: rules ?? [],
  });
}

/** Everything that stays the same for the life of the table. */
export function readFeatures(options) {
  const {
    rowKey = 'id', pagination, menu, persistSettings = true, sortable = true, filterable = true, resizable = true, bordered = true,
    fillWidth = true, maxHeight = null, renderCellHTML = false, i18nMessages, storageAdapter, onChange = () => {},
  } = options;
  if (typeof onChange !== 'function') fail('onChange must be a function.');
  warnUnknown(options, OPTIONS, 'the option');
  for (const name of unknownTexts(i18nMessages)) warn(`i18nMessages: there is no text "${name}".`);
  return {
    rowKey: typeof rowKey === 'function' ? guard(rowKey, () => undefined, 'rowKey') : (row) => row[rowKey],
    paging: readPagination(pagination),
    menu: readMenu(menu),
    persist: Array.isArray(persistSettings) ? listOf(persistSettings, STATE_FIELDS, 'persistSettings') : Boolean(persistSettings),
    defaults: { sortable, filterable, resizable },
    bordered,
    fillWidth,
    maxHeight: typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight,
    asHTML: renderCellHTML,
    messages: i18nMessages,
    storageAdapter,
    onChange: guard(onChange, () => {}, 'onChange'),
  };
}
