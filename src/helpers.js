/** Shortcuts for the most common columns. Each returns an ordinary column definition. */
import { readableOn } from './core/color.js';
import { toDate } from './core/date.js';
import { isBlank, textOf } from './core/value.js';
import { formatDate } from './ui/cell.js';
import { h } from './ui/dom.js';

const hexColors = new Map();

/** Any CSS colour as #rrggbb. Null for one that the browser does not know or that lets the background through. */
function toHex(color) {
  if (!hexColors.has(color)) {
    const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
    context.fillStyle = 'transparent';
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
    hexColors.set(color, alpha === 255 ? `#${[red, green, blue].map((channel) => channel.toString(16).padStart(2, '0')).join('')}` : null);
  }
  return hexColors.get(color);
}

/** A colour with the variables of the page filled in; a canvas cannot look them up. */
function resolveVariables(color) {
  if (!color.includes('var(')) return color;
  const probe = document.createElement('i');
  probe.style.backgroundColor = color;
  document.documentElement.append(probe);
  const { backgroundColor } = getComputedStyle(probe);
  probe.remove();
  return backgroundColor;
}

function badge(text, color) {
  const element = h('span', { class: 'excelike-status' }, text);
  const hex = toHex(resolveVariables(color));
  element.style.backgroundColor = color;
  if (hex) element.style.color = readableOn(hex);
  return element;
}

export const ColumnHelpers = {
  text: (key, title, options) => ({ key, title, width: 150, grow: !options?.width, ...options }),

  /** Digits are grouped: 1,234. `currency` is put in front: ¥1,234. */
  number(key, title, { currency = '', ...options } = {}) {
    const format = (value) => (typeof value === 'number' ? `${value < 0 ? '-' : ''}${currency}${Math.abs(value).toLocaleString()}` : textOf(value));
    return { key, title, type: 'number', width: 120, grow: !options.width, format, ...options };
  },

  date(key, title, options) {
    const format = (value, row, locale) => {
      const date = toDate(value, true);
      return date ? formatDate(date, locale) : textOf(value);
    };
    return { key, title, type: 'date', width: 130, grow: !options?.width, format, ...options };
  },

  /** A coloured label. `colors` is { value: 'any CSS colour' }. */
  status(key, title, colors = {}, options = {}) {
    const known = new Map(Object.entries(colors));
    const render = (value) => (known.has(String(value)) && !isBlank(value) ? badge(textOf(value), known.get(String(value))) : document.createTextNode(textOf(value)));
    return { key, title, width: 100, grow: !options.width, render, ...options };
  },

  /**
   * Buttons in every row, left out of the CSV file. `onClick(row)` runs on a press; without it, listen
   * on the page and read `data-action` and `data-id` (the `id` or `key` of the row).
   * The column has the key "actions": give a second one its own in `options`.
   * @param {{key: string, label: string, onClick?: (row: object) => void}[]} actions
   */
  actions(title, actions, options) {
    const render = (_, row) => h('span', { class: 'excelike-actions' }, actions.map(({ key, label, onClick }) => h('button', {
      class: 'excelike-btn is-small', dataset: { action: key, id: textOf(row.id ?? row.key) }, onclick: onClick && (() => onClick(row)),
    }, label)));
    return { key: 'actions', title: title || 'Actions', width: 120, sortable: false, filterable: false, render, csvValue: false, ...options };
  },
};
