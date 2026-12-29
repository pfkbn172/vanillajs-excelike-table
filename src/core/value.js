/** What a cell value is: blank, number, date, boolean or text — decided here and nowhere else. */
import { dateText, toDate } from './date.js';
import { isObject } from './util.js';

const PLAIN_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i;
const TYPED_NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const NUMBER_DECORATION = /[,¥$€£%]/g;

/** Without full-width forms, spaces, and the invisible marks and other signs that some languages write in numbers. */
const tidy = (text) => text.normalize('NFKC').replace(/[\s'’٬\p{Cf}]/gu, '').replace('\u2212', '-');

/** Rows looked at to decide the type of a column. */
const SAMPLE = 1000;

/** Nothing to see: also an empty list or a Date without a time. */
export const isBlank = (value) => value === null || value === undefined || value === ''
  || (typeof value === 'object' && ((Array.isArray(value) && !value.length) || (value instanceof Date && Number.isNaN(value.getTime()))));

/**
 * Read a number. Text counts only when it is written as a plain number: "007" stays a code, and so
 * does a card number, which is too long to be one without losing digits.
 * In a column that the application declares as numbers, "１,０００" and "¥1,000" are read as well.
 */
export function toNumber(value, declared = false) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return NaN;
  if (declared) {
    const text = tidy(value).replace(NUMBER_DECORATION, '');
    return TYPED_NUMBER.test(text) ? Number(text) : NaN;
  }
  const number = PLAIN_NUMBER.test(value) ? Number(value) : NaN;
  return Number.isInteger(number) && !Number.isSafeInteger(number) ? NaN : number;
}

/** Number text as a person types it, with the digits and the decimal sign of their language, written plainly: "1.234,5" in German is "1234.5". */
export function plainNumber(text, language) {
  const format = new Intl.NumberFormat(language, { useGrouping: false });
  const digits = [...format.format(9876543210)].reverse();
  const plain = [...tidy(text)].map((char) => (digits.includes(char) ? digits.indexOf(char) : char)).join('').replace('٫', '.');
  if (format.formatToParts(0.5).find(({ type }) => type === 'decimal').value !== ',') return plain.replaceAll(',', '');
  // Without a comma, a "." that does not stand before three digits can only be meant as the decimal sign.
  const isGrouped = plain.includes(',') || /^\D*[1-9]\d{0,2}(?:\.\d{3})+\D*$/.test(plain);
  return isGrouped ? plain.replaceAll('.', '').replaceAll(',', '.') : plain;
}

/** Read what a person typed. */
export const readTyped = (text, language) => toNumber(plainNumber(text, language), true);

/** A number as a person would type it; readTyped() gives the same number back. */
export const writeTyped = (number, language) => number.toLocaleString(language, { useGrouping: false, maximumFractionDigits: 20 });

/** The value as plain text, the same in every language. */
export function textOf(value) {
  if (isBlank(value)) return '';
  if (value instanceof Date) return dateText(value);
  if (Array.isArray(value)) return value.map(textOf).join(', ');
  if (isObject(value)) {
    try {
      return JSON.stringify(value);
    } catch {
      return '';
    }
  }
  return String(value);
}

function kindOf(value) {
  if (typeof value === 'number' || !Number.isNaN(toNumber(value))) return 'number';
  if (typeof value === 'boolean') return 'boolean';
  return toDate(value) ? 'date' : 'text';
}

/** The type of a column: what more than half of its non-blank values are, otherwise text. */
export function inferType(rows, read) {
  const count = { number: 0, date: 0, boolean: 0, text: 0 };
  let seen = 0;
  for (const row of rows) {
    const value = read(row);
    if (isBlank(value)) continue;
    count[kindOf(value)]++;
    if (++seen === SAMPLE) break;
  }
  return ['number', 'date', 'boolean'].find((kind) => count[kind] * 2 > seen) ?? 'text';
}
