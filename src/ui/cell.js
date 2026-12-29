/** What a cell shows, as content for the table and as plain text for lists and CSV. */
import { toDate } from '../core/date.js';
import { guard, own } from '../core/util.js';
import { isBlank, textOf } from '../core/value.js';

const dateFormats = {};

/** "2026/1/5" — in the language of the table for Japanese, otherwise the one of the browser. */
export function formatDate(date, locale) {
  const language = locale === 'ja' ? 'ja-JP' : undefined;
  const id = language ?? 'browser';
  if (!own(dateFormats, id)) dateFormats[id] = new Intl.DateTimeFormat(language);
  return dateFormats[id].format(date);
}

/** The text inside markup, read without running or loading anything. */
function textOfHTML(html) {
  if (!/[<&]/.test(html)) return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  for (const lineBreak of template.content.querySelectorAll('br')) lineBreak.replaceWith('\n');
  return template.content.textContent;
}

function defaultText(value, locale) {
  if (!(value instanceof Date)) return textOf(value);
  const date = toDate(value);
  const time = textOf(value).slice(11, 16);
  return date ? formatDate(date, locale) + (time && ` ${time}`) : '';
}

function display({ key, read, format, render }, { locale, asHTML }) {
  const plain = (row) => defaultText(read(row), locale);
  const formatted = format ? guard((row) => textOf(format(read(row), row, locale)), plain, `format of column "${key}"`) : plain;
  if (render) {
    const content = guard((row) => render(read(row), row), plain, `render of column "${key}"`);
    const contentText = (row) => {
      const result = content(row);
      return result instanceof Node ? result.textContent : textOfHTML(textOf(result));
    };
    const fill = (td, row) => {
      const result = content(row);
      if (result instanceof Node) td.append(result);
      else td.innerHTML = textOf(result);
    };
    return { text: format ? formatted : contentText, fill };
  }
  if (asHTML) return { text: (row) => textOfHTML(formatted(row)), fill: (td, row) => { td.innerHTML = formatted(row); } };
  return { text: formatted, fill: (td, row) => { td.textContent = formatted(row); } };
}

/**
 * Prepare a column for output. `format` returns text; `render` returns a node or a string of HTML
 * (with both, `format` is the text of the filter list and the CSV file);
 * `csvValue` returns what goes into a CSV file: without it, numbers, booleans and dates are written
 * as data and everything else as shown. If one of them throws, the plain value is used.
 * @returns {{text: (row) => string, fill: (td: HTMLElement, row) => void, csv: (row) => any}}
 */
export function createCell(column, context) {
  const { key, read, type, csvValue } = column;
  const shown = display(column, context);
  const data = (row) => (isBlank(read(row)) || type === 'text' ? shown.text(row) : read(row));
  return { ...shown, csv: csvValue ? guard((row) => csvValue(read(row), row), data, `csvValue of column "${key}"`) : data };
}
