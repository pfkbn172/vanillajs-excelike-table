/** "Choose by range": from … to …, for numbers (with a slider) and for days. Both ends are included. */
import { toDay } from '../core/date.js';
import { filterRows, normalizeFilter } from '../core/filter.js';
import { readTyped, toNumber, writeTyped } from '../core/value.js';
import { checkbox, h, uniqueId } from './dom.js';

const NUMBER = {
  names: ['min', 'max'],
  parse: (text) => readTyped(text),
  write: (number) => writeTyped(number),
  isValid: Number.isFinite,
  props: { type: 'text', inputmode: 'decimal' },
  format: (number) => number.toLocaleString(undefined, { maximumFractionDigits: 20 }),
};
const DAY = {
  names: ['from', 'to'],
  parse: (text) => toDay(text),
  write: (day) => day,
  isValid: Boolean,
  props: { type: 'date', max: '9999-12-31' },
  format: (day) => day.replace(/-/g, '/'),
};

/** Smallest and largest valid value of the column, or null when it has none. */
function extent({ read, declared, type }, rows) {
  let low = null;
  let high = null;
  for (const row of rows) {
    const value = type === 'date' ? toDay(read(row), declared) : toNumber(read(row), declared);
    if (value === '' || Number.isNaN(value) || Math.abs(value) === Infinity) continue;
    if (low === null || value < low) low = value;
    if (high === null || value > high) high = value;
  }
  return low === null ? null : [low, high];
}

export class RangeFilter {
  #context;
  #kind;
  #inputs;
  #blanks;
  #message;
  #sliders = [];

  /** Same context as ValuesFilter, and `onError(element)` when a message appeared. */
  constructor(context) {
    const { column, allRows, filter, t } = context;
    this.#context = context;
    this.#kind = column.type === 'date' ? DAY : NUMBER;
    const { names, props, format, write } = this.#kind;
    const range = extent(column, allRows);
    this.#message = h('p', { class: 'excelike-error', role: 'alert', id: uniqueId('error') });
    this.#inputs = names.map((name) => h('input', { class: 'excelike-input', ...props, value: filter?.[name] === undefined ? '' : write(filter[name]), autocomplete: 'off', autofocus: name === names[0], 'aria-describedby': this.#message.id, dataset: { role: name }, oninput: () => this.#changed() }));
    const blanks = checkbox(t('filter.includeBlanks'), { checked: Boolean(filter?.blanks), dataset: { role: 'blanks' }, onchange: () => this.#changed() });
    this.#blanks = blanks.querySelector('input');
    this.el = h('div', { class: 'excelike-range' },
      h('div', { class: 'excelike-fields' }, names.map((name, i) => h('label', { class: 'excelike-field' }, h('span', {}, t(`filter.${name}`)), this.#inputs[i]))),
      this.#kind === NUMBER && range && range[0] < range[1] && this.#slider(range),
      range && h('p', { class: 'excelike-hint', dataset: { role: 'data-range' } }, t('filter.dataRange', { min: format(range[0]), max: format(range[1]) })),
      blanks,
      this.#message);
    this.#moveSliders();
  }

  /** How many rows would be shown, null while nothing can be confirmed. */
  get count() {
    if (this.error) return null;
    const { column, rows } = this.#context;
    const filter = this.read();
    return filter ? filterRows(rows, [column], { [column.key]: filter }).length : rows.length;
  }

  get error() {
    const { isValid } = this.#kind;
    const values = this.#values;
    if (this.#inputs.some((input, i) => (input.value.trim() || input.validity.badInput) && !isValid(values[i]))) return this.#context.t('filter.invalid');
    return values.every(isValid) && values[0] > values[1] ? this.#context.t('filter.reversed') : '';
  }

  read() {
    const [low, high] = this.#kind.names;
    const [from, to] = this.#values.map((value) => (this.#kind.isValid(value) ? value : null));
    return normalizeFilter({ [low]: from, [high]: to, blanks: this.#blanks.checked });
  }

  get #values() {
    return this.#inputs.map((input) => this.#kind.parse(input.value));
  }

  #changed() {
    const { error } = this;
    const isNew = error !== this.#message.textContent;
    this.#message.textContent = error;
    for (const input of this.#inputs) input.setAttribute('aria-invalid', String(Boolean(error)));
    this.#moveSliders();
    this.#context.onInput();
    if (isNew && error) this.#context.onError(this.#message);
  }

  /** Two native sliders on one track, so that arrow keys and screen readers work by themselves. */
  #slider([min, max]) {
    const { t } = this.#context;
    const step = Number.isInteger(min) && Number.isInteger(max) ? 1 : 'any';
    this.#sliders = this.#kind.names.map((name, i) => h('input', {
      type: 'range', min, max, step, 'aria-label': t(`filter.${name}`), dataset: { slider: name },
      oninput: ({ target }) => {
        const others = Number(this.#sliders[1 - i].value);
        const value = i ? Math.max(Number(target.value), others) : Math.min(Number(target.value), others);
        // Steps between the ends come with rounding noise; the ends and whole numbers are exact.
        const isExact = step === 1 || value === min || value === max;
        this.#inputs[i].value = writeTyped(isExact ? value : Number(value.toPrecision(12)));
        this.#changed();
      },
    }));
    return h('div', { class: 'excelike-slider' }, this.#sliders);
  }

  #moveSliders() {
    this.#sliders.forEach((slider, i) => {
      const value = this.#values[i];
      slider.value = String(Number.isFinite(value) ? value : i ? slider.max : slider.min);
    });
    // Where both handles meet, the one in front must be the one that still has room to move.
    const [low] = this.#sliders;
    if (low) low.style.zIndex = Number(low.value) > (Number(low.min) + Number(low.max)) / 2 ? '1' : '';
  }
}
