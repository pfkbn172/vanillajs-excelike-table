import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isColor, readableOn } from '../../src/core/color.js';
import { compileRules, formatStyle, MAX_RULES, normalizeRule, normalizeRules } from '../../src/core/rules.js';

const RED = { backgroundColor: '#ff0000' };
const columns = [['name', 'text'], ['price', 'number'], ['day', 'date']].map(([key, type]) => ({ key, type, read: (row) => row[key] }));
const cells = new Map(columns.map(({ key, read }) => [key, { text: (row) => (key === 'day' ? new Date(read(row)).toLocaleDateString('ja-JP') : String(read(row))) }]));
const matches = (rule, row) => Boolean(compileRules(normalizeRules([{ format: RED, ...rule }]), columns, cells)(row)(rule.column));

test('every operator', () => {
  const cases = [
    ['equals', 10, [10, '10'], [9, null]], ['not-equals', 10, [9], [10, null]],
    ['greater', 10, [11], [10, null]], ['greater-equal', 10, [10], [9]],
    ['less', 10, [9, -1], [10, null]], ['less-equal', '¥1,000', [1000], [1001, 'x']],
    ['contains', 1, [210], [2]], ['not-contains', 1, [2], [210, null]],
  ];
  for (const [operator, value, yes, no] of cases) {
    for (const price of yes) assert.ok(matches({ column: 'price', operator, value }, { price }), `${price} ${operator} ${value}`);
    for (const price of no) assert.ok(!matches({ column: 'price', operator, value }, { price }), `${price} ${operator} ${value}`);
  }
  assert.ok(matches({ column: 'name', value: 'ABC' }, { name: 'abc' }));
  assert.ok(matches({ column: 'day', operator: 'less', value: '2026/1/6' }, { day: new Date(2026, 0, 5) }));
  assert.ok(!matches({ column: 'price', operator: 'greater', value: 'cheap' }, { price: 1 }));
  assert.ok(matches({ column: 'price', dataType: 'text', value: '010' }, { price: '010' }));
  for (const value of ['2026/1/5', '2026-01']) {
    assert.ok(matches({ column: 'day', operator: 'contains', value }, { day: '2026-01-05' }), `${value}: as shown and as data`);
    assert.ok(!matches({ column: 'day', operator: 'not-contains', value }, { day: '2026-01-05' }));
  }
});

test('the first rule wins, format by format', () => {
  const paint = compileRules(normalizeRules([
    { column: 'price', operator: 'greater', value: 5, format: RED },
    { column: 'price', operator: 'greater', value: 1, applyTo: 'row', format: { backgroundColor: '#00ff00', bold: true } },
    { column: 'gone', value: 1, format: RED },
  ]), columns, cells)({ price: 9 });
  assert.deepEqual(paint('price'), { backgroundColor: '#ff0000', bold: true });
  assert.deepEqual(paint('name'), { backgroundColor: '#00ff00', bold: true });
  assert.equal(compileRules([], columns, cells), null);
});

test('the form of version 2 is understood', () => {
  const rule = normalizeRule({ id: 7, name: 'n', condition: { column: 'price', operator: 'less', value: 5, dataType: 'number' }, format: { color: '#ffffff', fontWeight: 'bold', fontStyle: 'italic', textDecoration: 'underline', backgroundColor: '' } });
  assert.deepEqual(rule, { id: '7', name: 'n', column: 'price', operator: 'less', value: '5', dataType: 'number', applyTo: 'cell', format: { textColor: '#ffffff', bold: true, italic: true, underline: true } });
});

test('mistakes in rules are explained; ids are unique', () => {
  const cases = [[1, /must be an object/], [{ value: 1 }, /needs a column/], [{ column: 'a', operator: '=' }, /operator must be one of/], [{ column: 'a' }, /needs a value/], [{ column: 'a', value: 1, format: { backgroundColor: 'red' } }, /written as #rrggbb \(got "red"\)/]];
  for (const [rule, message] of cases) assert.throws(() => normalizeRule(rule), message);
  assert.throws(() => normalizeRules({}), /must be an array/);
  assert.throws(() => normalizeRules(Array(MAX_RULES + 1).fill({ column: 'a', value: 1 })), /up to 100/);
  assert.notEqual(normalizeRule({ column: 'a', value: 1 }).id, normalizeRule({ column: 'a', value: 1 }).id);
});

test('only #rrggbb is a colour, and text on it stays readable', () => {
  assert.deepEqual(['#A1b2C3', 'red', '#fff', 'url(x)', 1].map(isColor), [true, false, false, false, false]);
  assert.deepEqual(['#ffffff', '#000000', '#ffff00', '#0000ff'].map(readableOn), ['#1f1f1f', '#ffffff', '#1f1f1f', '#ffffff']);
  assert.equal(formatStyle({ backgroundColor: '#000000' }).color, '#ffffff');
  assert.deepEqual(formatStyle({ textColor: '#123456', bold: true, italic: true, underline: true }), { backgroundColor: '', color: 'color-mix(in srgb, #123456 var(--_tint), white)', fontWeight: 'bold', fontStyle: 'italic', textDecoration: 'underline' });
  assert.equal(formatStyle({}).color, '');
});
