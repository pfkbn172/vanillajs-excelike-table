/**
 * Everything about the table that can change while it is on screen. The state is the application's
 * defaults plus the changes made since; only the changes are saved, so a new default still reaches
 * people who never touched that setting.
 */
import { MIN_WIDTH } from './column.js';
import { normalizeFilter } from './filter.js';
import { normalizeRules } from './rules.js';
import { dict, fail, isRecord } from './util.js';

export const FONT_SIZES = ['smallest', 'small', 'medium', 'large', 'largest'];
export const CELL_PADDINGS = ['narrow', 'standard', 'wide'];
export const THEMES = ['classic', 'modern', 'professional', 'ocean', 'dark', 'subtle', 'vibrant', 'nature'];

const oneOf = (allowed) => (value, name) => (allowed.includes(value) ? value : fail(`${name} must be one of ${allowed.join(', ')} (got ${JSON.stringify(value)}).`));
const keys = (value, name) => (Array.isArray(value) ? [...new Set(value.map(String))] : fail(`${name} must be an array of column keys.`));
const wholeNumber = (value, name) => (Math.floor(Number(value)) >= 1 ? Math.floor(Number(value)) : fail(`${name} must be a number of 1 or more (got ${JSON.stringify(value)}).`));
const record = (value, name) => (isRecord(value) && !(value instanceof Date) ? Object.entries(value) : fail(`${name} must be an object with column keys.`));

/** One entry per part of the state: how a value from outside becomes a valid one, or an error that explains itself. */
const PARSE = {
  sort(value) {
    if (value === null || value === undefined) return null;
    if (!isRecord(value) || value.column === undefined) fail('sort must be { column, direction } or null.');
    return { column: String(value.column), direction: oneOf(['asc', 'desc'])(value.direction ?? 'asc', 'sort direction') };
  },
  filters: (value, name) => dict(record(value, name).map(([key, filter]) => [key, normalizeFilter(filter)]).filter(([, filter]) => filter)),
  widths: (value, name) => dict(record(value, name).map(([key, width]) => [key, Number.isFinite(width) ? Math.max(MIN_WIDTH, Math.round(width)) : fail(`the width of "${key}" must be a number.`)])),
  pinned: keys,
  hidden: keys,
  pageSize: wholeNumber,
  fontSize: oneOf(FONT_SIZES),
  cellPadding: oneOf(CELL_PADDINGS),
  wrapText: Boolean,
  locale: (value, name) => (typeof value === 'string' && value ? value : fail(`${name} must be a language code such as "en" or "ja".`)),
  theme: oneOf(THEMES),
  rules: normalizeRules,
};

export const STATE_FIELDS = Object.keys(PARSE);

/** Check a set of changes; anything invalid throws. */
export const parseState = (changes) => Object.fromEntries(STATE_FIELDS.filter((name) => changes[name] !== undefined).map((name) => [name, PARSE[name](changes[name], name)]));

/** Lists and tables whose entries are checked one by one when they come from storage. */
const salvageEntries = (value) => {
  if (Array.isArray(value)) return [value.map((item) => [item]), (parts) => parts.flat()];
  if (isRecord(value)) return [Object.entries(value).map(([key, item]) => ({ [key]: item })), (parts) => dict(parts.flatMap(Object.entries))];
  return [[], null];
};

/** Like parseState for saved data, which may be old or damaged: keep what is valid, drop the rest. */
export function salvageState(saved) {
  const attempt = (name, value) => {
    try {
      return [PARSE[name](value, name)];
    } catch {
      return [];
    }
  };
  if (!isRecord(saved)) return {};
  return Object.fromEntries(STATE_FIELDS.flatMap((name) => {
    if (saved[name] === undefined) return [];
    const whole = attempt(name, saved[name]);
    if (whole.length) return [[name, whole[0]]];
    const [entries, join] = salvageEntries(name === 'sort' ? null : saved[name]);
    return join ? [[name, join(entries.flatMap((entry) => attempt(name, entry)))]] : [];
  }));
}
