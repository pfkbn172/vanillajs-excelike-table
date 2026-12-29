/** Turn what the application wrote for `columns` into complete column objects. */
import { fail, guard, isRecord, warn } from './util.js';
import { inferType, isBlank } from './value.js';

export const DEFAULT_WIDTH = 150;
export const MIN_WIDTH = 50;

/** Rows looked at to find the keys when `columns` is omitted. */
const KEY_SAMPLE = 1000;

/** What a definition may contain. */
const PROPERTIES = [
  'key', 'dataIndex', 'title', 'width', 'grow', 'type', 'filterType', 'align', 'sortable', 'filterable', 'resizable', 'hideable', 'pinned', 'hidden',
  'format', 'render', 'csvValue', 'sorter', 'onFilter',
];

const TYPES = ['text', 'number', 'date', 'boolean'];
const FILTER_TYPES = { text: 'text', number: 'number', range: 'number', 'date-hierarchy': 'date' };

const oneOf = (value, allowed, name) => (allowed.includes(value) ? value : fail(`${name} must be one of ${allowed.join(', ')} (got ${JSON.stringify(value)}).`));
const optional = (fn, name) => (fn === undefined || fn === null || typeof fn === 'function' ? fn ?? null : fail(`${name} must be a function.`));

/** Width in px as a number: 120, "120" or "120px". Null when none is given. */
function readWidth(value, name) {
  if (isBlank(value)) return null;
  const width = Number(typeof value === 'string' ? value.replace(/px$/, '') : value);
  return width > 0 && Number.isFinite(width) ? Math.max(MIN_WIDTH, width) : fail(`${name} must be a number of px (got ${JSON.stringify(value)}).`);
}

/** Definitions with a unique `key`, a title and a width. Independent of the data. */
export function normalizeDefinitions(definitions) {
  if (!Array.isArray(definitions)) fail('columns must be an array.');
  const seen = new Set();
  return definitions.map((definition, i) => {
    if (Array.isArray(definition)) fail(`columns[${i}] must be an object or a key.`);
    const source = isRecord(definition) ? definition : { key: definition };
    const id = source.key ?? source.dataIndex;
    if (isBlank(id)) fail(`columns[${i}] needs a key.`);
    const key = String(id);
    if (seen.has(key)) fail(`columns contains the key "${key}" twice.`);
    seen.add(key);
    const at = (name) => `column "${key}": ${name}`;
    const { type = null, filterType = null, align = null } = source;
    const field = source.dataIndex ?? id;
    const width = readWidth(source.width, at('width'));
    for (const name of Object.keys(source)) {
      if (!PROPERTIES.includes(name)) warn(`${at(`"${name}"`)} is not a known property and has no effect.`);
    }
    return {
      key,
      title: String(source.title ?? key),
      width: width ?? DEFAULT_WIDTH,
      grow: source.grow ?? width === null,
      pinned: Boolean(source.pinned),
      hidden: Boolean(source.hidden),
      sortable: source.sortable,
      filterable: source.filterable,
      resizable: source.resizable,
      hideable: source.hideable !== false,
      declaredType: type ? oneOf(type, TYPES, at('type')) : null,
      filterType: filterType ? oneOf(filterType, Object.keys(FILTER_TYPES), at('filterType')) : null,
      align: align ? oneOf(align, ['left', 'center', 'right'], at('align')) : null,
      field,
      isComputed: Boolean(source.format || source.render || source.csvValue),
      read: (row) => row[field],
      format: optional(source.format, at('format')),
      render: optional(source.render, at('render')),
      inCSV: source.csvValue !== false,
      csvValue: optional(source.csvValue || null, at('csvValue')),
      sorter: source.sorter ? guard(optional(source.sorter, at('sorter')), () => 0, at('sorter')) : null,
      onFilter: source.onFilter ? guard(optional(source.onFilter, at('onFilter')), () => true, at('onFilter')) : null,
    };
  });
}

/** Keys of the columns that no row has a value for: probably misspelled. */
export const missingKeys = (definitions, rows) => definitions.filter(({ field, isComputed }) => !isComputed && !rows.some((row) => field in row)).map(({ key }) => key);

/** The keys of the rows, in the order they first appear: the columns when none are given. */
export const keysOf = (rows) => [...new Set(rows.slice(0, KEY_SAMPLE).flatMap((row) => Object.keys(row)))];

const declaredTypeOf = ({ declaredType, filterType }) => declaredType ?? (filterType === 'text' ? null : FILTER_TYPES[filterType] ?? null);

/** The type of each column: declared by the application, otherwise decided from the values. */
export const typesOf = (definitions, rows) => definitions.map((column) => declaredTypeOf(column) ?? inferType(rows, column.read));

/**
 * Columns ready for use, with the switches of the whole table applied.
 * @param {object[]} definitions result of normalizeDefinitions
 * @param {string[]} types result of typesOf
 * @param {{sortable: boolean, filterable: boolean, resizable: boolean}} defaults
 */
export function resolveColumns(definitions, types, defaults) {
  return definitions.map((column, i) => {
    const type = types[i];
    const enabled = (name) => (column[name] ?? defaults[name]) !== false;
    return {
      ...column,
      type,
      declared: Boolean(declaredTypeOf(column)),
      align: column.align ?? (type === 'number' ? 'right' : 'left'),
      sortable: enabled('sortable'),
      filterable: enabled('filterable'),
      resizable: enabled('resizable'),
      hasRange: column.filterType !== 'text' && (type === 'number' || type === 'date'),
    };
  });
}

/** Visible columns in display order: pinned ones first. */
export function visibleColumns(columns, hidden, pinned) {
  const shown = columns.filter(({ key }) => !hidden.includes(key));
  const isPinned = ({ key }) => pinned.includes(key);
  return [...shown.filter(isPinned), ...shown.filter((column) => !isPinned(column))];
}

/**
 * Width of each column in px. With `fill`, free space is shared by the columns that may grow: those
 * without a width of their own, unless `grow` says otherwise. As soon as a person has resized a
 * column nothing is stretched any more: like in Excel, dragging one column never moves the others.
 */
export function columnWidths(columns, widths, fill, available) {
  const result = new Map(columns.map((column) => [column.key, widths[column.key] ?? column.width]));
  if (!fill || columns.some(({ key }) => widths[key] !== undefined)) return result;
  const growing = columns.filter(({ grow }) => grow);
  const free = available - [...result.values()].reduce((sum, width) => sum + width, 0);
  if (free <= 0 || !growing.length) return result;
  const base = growing.reduce((sum, { key }) => sum + result.get(key), 0);
  let left = Math.floor(free);
  growing.forEach(({ key }, i) => {
    const share = i === growing.length - 1 ? left : Math.floor((free * result.get(key)) / base);
    left -= share;
    result.set(key, result.get(key) + share);
  });
  return result;
}
