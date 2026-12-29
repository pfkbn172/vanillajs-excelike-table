/**
 * Filters. One column has at most one of:
 *   { include: [values] }        only these values
 *   { exclude: [values] }        everything but these (values that arrive later are shown)
 *   { min, max, blanks }         numbers from min to max
 *   { from, to, blanks }         days from … to …
 * A blank cell (null, undefined, "") is written as null in the lists.
 */
import { toDay } from './date.js';
import { sortBy } from './sort.js';
import { fail, isRecord } from './util.js';
import { isBlank, textOf, toNumber } from './value.js';

/** The day in a cell of a date column, "" when there is none. */
const dayIn = (column, value) => (column.type === 'date' ? toDay(value, column.declared) : '');

/**
 * Two cells are "the same value" in a filter when their keys are equal: as in Excel, upper and lower
 * case do not matter. Blank cells have the key null.
 */
export function keyOf(column, value) {
  if (isBlank(value)) return null;
  return dayIn(column, value) || textOf(value).toLowerCase();
}

const limit = (value, parse, valid, name) => {
  if (isBlank(value)) return {};
  const parsed = parse(value, true);
  return valid(parsed) ? { [name]: parsed } : fail(`filter "${name}" is not valid (got ${JSON.stringify(value)}).`);
};

/** Check a filter given by the application or read from storage. Returns null when it filters nothing. */
export function normalizeFilter(input) {
  if (isBlank(input)) return null;
  if (!isRecord(input) || input instanceof Date) return normalizeFilter({ include: [input].flat() });
  for (const name of ['include', 'exclude']) {
    if (input[name] === undefined) continue;
    if (!Array.isArray(input[name])) fail(`filter "${name}" must be an array of values.`);
    return input[name].length ? { [name]: input[name].map((value) => (isBlank(value) ? null : value)) } : null;
  }
  const bounds = {
    ...limit(input.min, toNumber, Number.isFinite, 'min'),
    ...limit(input.max, toNumber, Number.isFinite, 'max'),
    ...limit(input.from, toDay, Boolean, 'from'),
    ...limit(input.to, toDay, Boolean, 'to'),
  };
  if (!Object.keys(bounds).length) {
    const known = ['min', 'max', 'from', 'to', 'blanks'].some((name) => name in input);
    return known ? null : fail('a filter must be an array of values, { exclude }, { min, max } or { from, to }.');
  }
  return { ...bounds, blanks: Boolean(input.blanks) };
}

/** The form returned by getFilters(): a plain array for the most common kind. */
export const publicFilter = (filter) => (filter.include ? [...filter.include] : { ...filter, ...(filter.exclude && { exclude: [...filter.exclude] }) });

/** The different values of a column, with how many rows have each and the first of those rows. */
export function countValues(column, rows) {
  const values = new Map();
  for (const row of rows) {
    const value = column.read(row);
    const key = keyOf(column, value);
    const entry = values.get(key);
    if (entry) entry.count++;
    else values.set(key, { key, value: isBlank(value) ? null : dayIn(column, value) || value, count: 1, row });
  }
  return values;
}

/** The values of a column for the checklist, in sort order, blank last. */
export const listValues = (column, rows, collator) => sortBy([...countValues(column, rows).values()], ({ value }) => value, column, 'asc', collator);

/** @returns {(row) => boolean} */
export function matcher(column, filter, rows) {
  const { read, declared, onFilter } = column;
  if (filter.include || filter.exclude) {
    const wanted = Boolean(filter.include);
    const keys = new Set((filter.include ?? filter.exclude).map((value) => keyOf(column, value)));
    if (!onFilter) return (row) => keys.has(keyOf(column, read(row))) === wanted;
    const chosen = filter.include ?? [...countValues(column, rows).values()].filter(({ key }) => !keys.has(key)).map(({ value }) => value);
    return (row) => chosen.some((value) => onFilter(value, row));
  }
  const isDay = filter.from !== undefined || filter.to !== undefined;
  const parse = isDay ? toDay : toNumber;
  const low = isDay ? filter.from ?? '0000' : filter.min ?? -Infinity;
  const high = isDay ? filter.to ?? '9999-99' : filter.max ?? Infinity;
  return (row) => {
    const value = read(row);
    if (isBlank(value)) return filter.blanks;
    const parsed = parse(value, declared);
    return parsed !== '' && parsed >= low && parsed <= high;
  };
}

/** Rows that pass every filter (AND). `except` leaves one column out, for that column's own list. */
export function filterRows(rows, columns, filters, except) {
  const tests = columns.filter(({ key }) => filters[key] && key !== except).map((column) => matcher(column, filters[column.key], rows));
  return tests.length ? rows.filter((row) => tests.every((test) => test(row))) : rows;
}
