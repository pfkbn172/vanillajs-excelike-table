/** Conditional formatting: "when a value matches, paint the cell or the row". The first rule in the list wins. */
import { isColor, readableOn } from './color.js';
import { toDay } from './date.js';
import { fail, isRecord } from './util.js';
import { isBlank, textOf, toNumber } from './value.js';

export const MAX_RULES = 100;
const MAX_TEXT = 1000;

const COMPARE = {
  equals: (a, b) => a === b,
  'not-equals': (a, b) => a !== b,
  greater: (a, b) => a > b,
  'greater-equal': (a, b) => a >= b,
  less: (a, b) => a < b,
  'less-equal': (a, b) => a <= b,
};
export const CONTAINS = ['contains', 'not-contains'];
export const OPERATORS = [...Object.keys(COMPARE), ...CONTAINS];

const lower = (value) => textOf(value).toLowerCase();
const PARSE = { number: (value) => toNumber(value, true), date: (value) => toDay(value, true) };

const colorOf = (value) => (isBlank(value) || isColor(value) ? value : fail(`the colours of a rule are written as #rrggbb (got ${JSON.stringify(value)}).`));

let sequence = 0;
const newId = () => `rule-${Date.now().toString(36)}-${(sequence++).toString(36)}`;

/** Accepts the flat form and the nested one of version 2 ({ condition: { column, … }, format: { color, … } }). */
export function normalizeRule(input) {
  if (!isRecord(input)) fail('a rule must be an object.');
  const { column, operator = 'equals', value: expected, dataType } = { ...input, ...input.condition };
  if (isBlank(column)) fail('a rule needs a column.');
  if (!OPERATORS.includes(operator)) fail(`rule operator must be one of ${OPERATORS.join(', ')} (got ${JSON.stringify(operator)}).`);
  if (isBlank(expected)) fail('a rule needs a value to compare with.');
  const { backgroundColor, textColor, color, bold, fontWeight, italic, fontStyle, underline, textDecoration } = input.format ?? {};
  const paint = { backgroundColor: colorOf(backgroundColor), textColor: colorOf(textColor ?? color) };
  return {
    id: String(input.id ?? newId()),
    ...(input.name && { name: String(input.name).slice(0, MAX_TEXT) }),
    column: String(column),
    operator,
    value: textOf(expected).slice(0, MAX_TEXT),
    ...(['text', 'number', 'date'].includes(dataType) && { dataType }),
    applyTo: input.applyTo === 'row' ? 'row' : 'cell',
    format: {
      ...(paint.backgroundColor && { backgroundColor: paint.backgroundColor }),
      ...(paint.textColor && { textColor: paint.textColor }),
      ...((bold ?? fontWeight) && { bold: true }),
      ...((italic ?? fontStyle) && { italic: true }),
      ...((underline ?? textDecoration) && { underline: true }),
    },
  };
}

export function normalizeRules(input) {
  if (!Array.isArray(input)) fail('rules must be an array.');
  if (input.length > MAX_RULES) fail(`rules can hold up to ${MAX_RULES} entries.`);
  return input.map(normalizeRule);
}

/** @returns {(row) => boolean} a blank cell never matches */
function test(rule, column, cell) {
  if (CONTAINS.includes(rule.operator)) {
    const words = lower(rule.value);
    // People search for what they see, applications for what is in the data.
    const found = (row) => lower(column.read(row)).includes(words) || lower(cell.text(row)).includes(words);
    const wanted = rule.operator === 'contains';
    return (row) => !isBlank(column.read(row)) && found(row) === wanted;
  }
  const parse = PARSE[rule.dataType ?? column.type] ?? lower;
  const compare = COMPARE[rule.operator];
  const expected = parse(rule.value);
  if (expected === '' || Number.isNaN(expected)) return () => false;
  return (row) => {
    const value = column.read(row);
    if (isBlank(value)) return false;
    const actual = parse(value);
    return actual !== '' && !Number.isNaN(actual) && compare(actual, expected);
  };
}

/**
 * Prepare the rules for these columns. Rules for columns that do not exist are ignored.
 * @param {object[]} rules
 * @param {object[]} columns
 * @param {Map<string, {text: (row) => string}>} cells what each column shows, by key
 * @returns {((row) => (columnKey: string) => object|null) | null}
 */
export function compileRules(rules, columns, cells) {
  const compiled = rules.flatMap((rule) => {
    const column = columns.find(({ key }) => key === rule.column);
    return column ? [{ ...rule, matches: test(rule, column, cells.get(column.key)) }] : [];
  }).reverse();
  if (!compiled.length) return null;
  return (row) => {
    const active = compiled.filter(({ matches }) => matches(row));
    return (key) => {
      const applied = active.filter(({ applyTo, column }) => applyTo === 'row' || column === key);
      return applied.length ? Object.assign({}, ...applied.map(({ format }) => format)) : null;
    };
  };
}

/** CSS for a format. Without a text colour, one that can be read on the background is chosen; without a background, the theme may lighten the text. */
export function formatStyle({ backgroundColor, textColor, bold, italic, underline }) {
  const onTheme = textColor && !backgroundColor;
  return {
    backgroundColor: backgroundColor ?? '',
    color: onTheme ? `color-mix(in srgb, ${textColor} var(--_tint), white)` : textColor ?? (backgroundColor ? readableOn(backgroundColor) : ''),
    fontWeight: bold ? 'bold' : '',
    fontStyle: italic ? 'italic' : '',
    textDecoration: underline ? 'underline' : '',
  };
}
