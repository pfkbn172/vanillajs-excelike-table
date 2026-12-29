/** CSV text as Excel and Google Sheets read it (RFC 4180, CRLF). */
import { textOf, toNumber } from './value.js';

/** Text a spreadsheet could run as a formula, also with full-width signs or leading spaces. */
const FORMULA = /^[\t\r]|^\s*[=+\-@＝＋－＠]/;

function field(value) {
  const text = textOf(value);
  const safe = typeof value !== 'number' && FORMULA.test(text) && Number.isNaN(toNumber(text)) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** @param {any[][]} rows */
export const toCSV = (rows) => rows.map((row) => row.map(field).join(',')).join('\r\n');
