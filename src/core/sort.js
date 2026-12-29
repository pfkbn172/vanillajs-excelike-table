/**
 * Sorting like Excel: numbers and dates, then text, then booleans; blanks are always last, also
 * in descending order. Upper and lower case are equal, and equal values keep their order.
 */
import { toDate } from './date.js';
import { isBlank, textOf, toNumber } from './value.js';

const RANK = { number: 0, text: 1, boolean: 2, invalid: 3, blank: 4 };

/** @returns {[rank: number, value: number|string]} */
function sortKey(value, { type, declared }) {
  if (isBlank(value)) return [RANK.blank, 0];
  if (typeof value === 'boolean') return [RANK.boolean, Number(value)];
  if (type === 'date' || value instanceof Date) {
    const date = toDate(value, declared);
    if (date) return [RANK.number, date.getTime()];
  }
  const number = type === 'number' ? toNumber(value, declared) : value;
  if (typeof number === 'number' && !Number.isNaN(number)) return [RANK.number, number];
  return typeof value === 'number' ? [RANK.invalid, 0] : [RANK.text, textOf(value)];
}

/** Position of each different text in alphabetical order; texts that compare equal share one. */
function rankTexts(texts, collator) {
  const sorted = [...new Set(texts)].sort(collator.compare);
  const ranks = new Map();
  let rank = 0;
  sorted.forEach((text, i) => {
    if (i && collator.compare(sorted[i - 1], text) !== 0) rank++;
    ranks.set(text, rank);
  });
  return ranks;
}

/**
 * @param {Array} items anything
 * @param {(item) => any} read the value to sort by
 * @param {{type: string, declared?: boolean}} column
 * @returns {Array} a new array
 */
export function sortBy(items, read, column, direction, collator) {
  const sign = direction === 'desc' ? -1 : 1;
  const keys = items.map((item) => sortKey(read(item), column));
  const texts = rankTexts(keys.filter(([rank]) => rank === RANK.text).map(([, text]) => text), collator);
  const ranks = keys.map(([rank]) => rank);
  const values = keys.map(([rank, value]) => (rank === RANK.text ? texts.get(value) : value));
  const last = (rank) => rank >= RANK.invalid;
  return items
    .map((_, i) => i)
    .sort((a, b) => {
      if (ranks[a] !== ranks[b]) return (ranks[a] - ranks[b]) * (last(ranks[a]) || last(ranks[b]) ? 1 : sign);
      return (values[a] < values[b] ? -1 : values[a] > values[b] ? 1 : 0) * sign || a - b;
    })
    .map((i) => items[i]);
}

/** Rows in the order of `sort` ({ column, direction }), or as they came when it names no column. */
export function sortRows(rows, columns, sort, collator) {
  const column = sort && columns.find(({ key }) => key === sort.column);
  if (!column) return rows;
  const { sorter, read } = column;
  const { direction } = sort;
  if (!sorter) return sortBy(rows, read, column, direction, collator);
  return [...rows].sort(direction === 'desc' ? (a, b) => sorter(b, a, direction) : (a, b) => sorter(a, b, direction));
}

export const createCollator = (locale) => new Intl.Collator(locale === 'ja' ? 'ja' : undefined, { sensitivity: 'accent', numeric: true });
