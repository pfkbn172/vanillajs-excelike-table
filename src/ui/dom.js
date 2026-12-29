/** Build elements. Text always goes in as text, so a value can never become markup. */

const SVG = 'http://www.w3.org/2000/svg';

/** 16×16 outlines. `solid` ones are filled. */
const ICONS = {
  settings: { path: 'M2 4.5h6M12 4.5h2M2 11.5h2M8 11.5h6M10 2.75v3.5M6 9.75v3.5' },
  filter: { path: 'M2.5 3h11L9.5 8v4.5l-3 1V8z' },
  filterActive: { path: 'M2.5 3h11L9.5 8v4.5l-3 1V8z', solid: true },
  ascending: { path: 'M8 13V3M4 7l4-4 4 4' },
  descending: { path: 'M8 3v10M4 9l4 4 4-4' },
  first: { path: 'M4 3v10M12 3L7 8l5 5' },
  previous: { path: 'M10 3L5 8l5 5' },
  next: { path: 'M6 3l5 5-5 5' },
  last: { path: 'M12 3v10M4 3l5 5-5 5' },
  close: { path: 'M3.5 3.5l9 9M12.5 3.5l-9 9' },
  check: { path: 'M3 8.5l3.5 3.5L13 4.5' },
  plus: { path: 'M8 3v10M3 8h10' },
};

export function icon(name) {
  const { path, solid } = ICONS[name];
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `excelike-icon${solid ? ' is-solid' : ''}`);
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

/**
 * h('button', { class: 'x', dataset: { page: 'next' }, onclick }, 'Next')
 * Names starting with "on" are listeners; true/false set or omit an attribute.
 */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  if (tag === 'button') element.type = 'button';
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name === 'dataset') Object.assign(element.dataset, value);
    else if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name === 'value' || name === 'checked') element[name] = value;
    else element.setAttribute(name, value === true ? '' : String(value));
  }
  element.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

export const button = (label, props, ...more) => h('button', { class: 'excelike-btn', ...props }, label, ...more);

/** A button that shows only an icon; its name is read aloud and shown on hover. */
export const iconButton = (name, label, props) => h('button', { class: 'excelike-icon-btn', 'aria-label': label, title: label, ...props }, icon(name));

export const checkbox = (label, props = {}) => h('label', { class: 'excelike-check' }, h('input', { type: 'checkbox', ...props }), h('span', {}, label));

export const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';

/** The element that has the focus, also inside a shadow tree. */
export const activeElement = (inside) => inside.getRootNode().activeElement;

let sequence = 0;
export const uniqueId = (name) => `excelike-${name}-${++sequence}`;

/** The key that confirms, except while an input method (Japanese, Chinese …) is still converting. */
export const isEnter = (event) => event.key === 'Enter' && !event.isComposing && event.keyCode !== 229;
