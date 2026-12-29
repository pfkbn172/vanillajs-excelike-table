/** Conditional formatting: the list of rules and the form for one of them. */
import { CONTAINS, MAX_RULES, OPERATORS, formatStyle, normalizeRule } from '../core/rules.js';
import { toDay } from '../core/date.js';
import { readTyped, toNumber, writeTyped } from '../core/value.js';
import { button, checkbox, h, icon, iconButton, uniqueId } from './dom.js';
import { openDialog } from './dialog.js';

const DEFAULT_BACKGROUND = '#ffe08a';
const DEFAULT_TEXT = '#c00000';
const STYLES = ['bold', 'italic', 'underline'];

/** How the value of a rule is compared: "contains" always looks at the text. */
const comparedAs = ({ operator, dataType }, column) => (CONTAINS.includes(operator) ? 'text' : dataType ?? column?.type);

/** The value of a rule as a person would type it. */
const shownValue = (rule, column) => {
  const type = comparedAs(rule, column);
  if (type === 'date') return toDay(rule.value, true) || rule.value;
  const number = type === 'number' ? toNumber(rule.value, true) : NaN;
  return Number.isNaN(number) ? rule.value : writeTyped(number);
};

const swatch = (format, text) => {
  const sample = h('span', { class: 'excelike-swatch' }, text);
  Object.assign(sample.style, formatStyle(format));
  return sample;
};

/**
 * @param {object} spec
 * @param {object[]} spec.columns
 * @param {() => object[]} spec.getRules
 * @param {(rules: object[]) => void} spec.onChange every change shows in the table at once
 */
export function openRulesDialog({ root, columns, getRules, onChange, t }) {
  const list = h('div', { class: 'excelike-rules' });
  const add = button(t('rules.add'), { dataset: { role: 'add' }, onclick: () => edit(null) });
  add.prepend(icon('plus'));
  const full = h('p', { class: 'excelike-hint' }, t('rules.full', { max: MAX_RULES }));

  const change = (rules) => {
    onChange(rules);
    refresh();
  };
  const move = (index, step) => {
    const rules = [...getRules()];
    rules.splice(index + step, 0, ...rules.splice(index, 1));
    change(rules);
    const [up, down] = list.children[index + step].querySelectorAll('[data-role=up], [data-role=down]');
    (down.disabled || (step < 0 && !up.disabled) ? up : down).focus();
  };
  const edit = (rule) => openRuleForm({
    root, columns, rule, t,
    onSave: (saved) => change(rule ? getRules().map((other) => (other.id === rule.id ? saved : other)) : [...getRules(), saved]),
  });
  const row = (rule, index, rules) => {
    const column = columns.find(({ key }) => key === rule.column);
    const summary = rule.name || t('rules.summary', { column: column?.title ?? rule.column, operator: t(`rules.is.${rule.operator}`), value: shownValue(rule, column) });
    return h('div', { class: 'excelike-rule', dataset: { rule: rule.id } },
      swatch(rule.format, summary),
      h('div', { class: 'excelike-rule-actions' },
        iconButton('ascending', t('rules.up'), { dataset: { role: 'up' }, disabled: index === 0, onclick: () => move(index, -1) }),
        iconButton('descending', t('rules.down'), { dataset: { role: 'down' }, disabled: index === rules.length - 1, onclick: () => move(index, 1) }),
        button(t('rules.edit'), { class: 'excelike-btn is-small', dataset: { role: 'edit' }, onclick: () => edit(rule) }),
        button(t('rules.delete'), { class: 'excelike-btn is-small', dataset: { role: 'delete' }, onclick: () => { change(getRules().filter(({ id }) => id !== rule.id)); add.focus(); } })));
  };
  const refresh = () => {
    const rules = getRules();
    list.replaceChildren(...(rules.length ? rules.map(row) : [h('p', { class: 'excelike-hint' }, t('rules.empty'))]));
    full.hidden = rules.length < MAX_RULES;
    add.disabled = !full.hidden || !columns.length;
  };
  refresh();
  openDialog({ root, name: 'rules', title: t('rules.title'), body: [list, full, add], closeLabel: t('dialog.close'), actions: [{ label: t('dialog.close') }] });
}

function openRuleForm({ root, columns, rule, onSave, t }) {
  const field = (label, control) => h('label', { class: 'excelike-field' }, h('span', {}, label), control);
  const select = (role, options, value) => {
    const element = h('select', { class: 'excelike-input', dataset: { role }, onchange: () => refresh() }, options.map(([id, text]) => h('option', { value: id }, text)));
    element.value = value;
    return element;
  };
  const color = (role, label, value, initial) => {
    const input = h('input', { type: 'color', value: value ?? initial, 'aria-label': label, dataset: { role }, oninput: () => { box.checked = true; refresh(); } });
    const toggle = checkbox(label, { checked: Boolean(value), dataset: { role: `${role}-on` }, onchange: () => refresh() });
    const box = toggle.querySelector('input');
    return { el: h('div', { class: 'excelike-color' }, toggle, input), read: () => (box.checked ? input.value : undefined) };
  };
  const findColumn = (name) => columns.find(({ key }) => key === name);
  const { format } = rule ?? { format: { backgroundColor: DEFAULT_BACKGROUND } };
  const choices = columns.map(({ key, title: text }) => [key, text]);
  // The column of a rule may be gone from the table.
  if (rule && !findColumn(rule.column)) choices.push([rule.column, rule.column]);
  const column = select('column', choices, rule?.column ?? columns[0]?.key);
  const operator = select('operator', OPERATORS.map((id) => [id, t(`rules.op.${id}`)]), rule?.operator ?? 'equals');
  const error = h('p', { class: 'excelike-error', role: 'alert', id: uniqueId('error') });
  const value = h('input', { class: 'excelike-input', type: 'text', value: rule ? shownValue(rule, findColumn(rule.column)) : '', autocomplete: 'off', autofocus: true, 'aria-describedby': error.id, dataset: { role: 'value' }, oninput: () => refresh() });
  const applyTo = select('apply-to', ['cell', 'row'].map((id) => [id, t(`rules.applyTo.${id}`)]), rule?.applyTo ?? 'cell');
  const background = color('background', t('rules.background'), format.backgroundColor, DEFAULT_BACKGROUND);
  const text = color('text-color', t('rules.textColor'), format.textColor, DEFAULT_TEXT);
  const styles = STYLES.map((name) => checkbox(t(`rules.${name}`), { checked: Boolean(format[name]), dataset: { role: name }, onchange: () => refresh() }));
  const preview = h('div', { class: 'excelike-preview' });

  const readFormat = () => ({
    backgroundColor: background.read(),
    textColor: text.read(),
    ...Object.fromEntries(STYLES.map((name, i) => [name, styles[i].querySelector('input').checked])),
  });
  /** What the application said about the comparison holds as long as the column stays the same. */
  const dataType = () => (rule?.column === column.value ? rule.dataType : undefined);
  const comparison = () => comparedAs({ operator: operator.value, dataType: dataType() }, findColumn(column.value));
  /** The value to compare with, null when it does not fit the column. */
  const readValue = () => {
    const typed = value.value.trim();
    if (comparison() !== 'number') return typed;
    return Number.isNaN(readTyped(typed)) ? null : readTyped(typed);
  };
  const problem = () => {
    if (!value.value.trim()) return 'rules.valueMissing';
    return readValue() === null ? 'rules.valueInvalid' : '';
  };
  const refresh = () => {
    // The browser knows how people here write a day: "1/5/2026" is not the same day everywhere.
    value.type = comparison() === 'date' ? 'date' : 'text';
    preview.replaceChildren(h('span', {}, t('rules.preview')), swatch(readFormat(), t('rules.sample')));
    if (error.textContent) error.textContent = problem() && t(problem());
  };
  refresh();
  openDialog({
    root, name: 'rule', title: t(rule ? 'rules.editTitle' : 'rules.newTitle'), closeLabel: t('dialog.close'),
    body: [
      field(t('rules.column'), column), field(t('rules.operator'), operator), field(t('rules.value'), value), error, field(t('rules.applyTo'), applyTo),
      h('div', { class: 'excelike-format' }, background.el, text.el, ...styles), preview,
    ],
    actions: [
      { label: t('dialog.cancel') },
      {
        label: t('rules.save'),
        primary: true,
        run: () => {
          const found = problem();
          if (found) {
            error.textContent = t(found);
            value.focus();
            return false;
          }
          onSave(normalizeRule({ id: rule?.id, name: rule?.name, dataType: dataType(), column: column.value, operator: operator.value, value: readValue(), applyTo: applyTo.value, format: readFormat() }));
          return true;
        },
      },
    ],
  });
}
