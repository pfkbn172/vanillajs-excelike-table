/**
 * Calendar dates. A day is always the date people see on a local calendar, written "YYYY-MM-DD",
 * so days can be compared as text and never shift with the time zone.
 */

const DATE_TEXT = /^(\d{4})(?:[-/.]|年)(\d{1,2})(?:[-/.]|月)(\d{1,2})日?(?:(?:T|\s+)(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/;

const pad = (number, length = 2) => String(number).padStart(length, '0');
const daysInMonth = (year, month) => new Date(year, month, 0).getDate();
const dayOf = (date) => `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * Read a date. `declared` is true for columns the application says are dates: then anything the
 * browser can parse is accepted (numbers, "Jan 5, 2026"). Otherwise only unambiguous forms are.
 * @returns {Date|null}
 */
export function toDate(value, declared = false) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string') {
    const match = DATE_TEXT.exec(value.trim());
    if (match) {
      const [year, month, day, hour, minute, second] = match.slice(1, 7).map((part) => Number(part ?? 0));
      if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month) || hour > 24 || minute > 59) return null;
      if (match[7]) return toDate(new Date(value.trim().replace(/\s+/, 'T').replace(/\//g, '-')));
      return new Date(year, month - 1, day, hour, minute, second);
    }
  }
  if (!declared || (typeof value !== 'string' && typeof value !== 'number') || /^\d{4}\D\d+\D\d+$/.test(value)) return null;
  return toDate(new Date(value));
}

/** "YYYY-MM-DD", or "" when the value is not a date. */
export function toDay(value, declared = false) {
  const date = toDate(value, declared);
  return date ? dayOf(date) : '';
}

/** A Date as text that sorts and reads the same everywhere: "2026-01-05" or "2026-01-05 09:30:00". */
export function dateText(date) {
  if (Number.isNaN(date.getTime())) return '';
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()];
  return dayOf(date) + (time.some(Boolean) ? ` ${time.map((part) => pad(part)).join(':')}` : '');
}
