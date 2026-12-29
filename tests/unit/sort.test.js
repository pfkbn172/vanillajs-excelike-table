import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCollator, sortBy, sortRows } from '../../src/core/sort.js';

const collator = createCollator('en');
const sorted = (values, type, direction = 'asc', declared = false) => sortBy(values, (value) => value, { type, declared }, direction, collator);

test('numbers by size, text by the alphabet with numbers inside it', () => {
  assert.deepEqual(sorted([10, 9, '2', -1], 'number'), [-1, '2', 9, 10]);
  assert.deepEqual(sorted(['b10', 'a', 'B9', 'A'], 'text'), ['a', 'A', 'B9', 'b10']);
  assert.deepEqual(sorted(['1,000', '20'], 'number', 'asc', true), ['20', '1,000']);
});

test('dates by time, whatever their form', () => {
  assert.deepEqual(sorted(['2026/2/1', '2026-01-05', '2025年12月1日'], 'date'), ['2025年12月1日', '2026-01-05', '2026/2/1']);
  const [early, late] = [new Date(1), new Date(2)];
  assert.deepEqual(sorted([late, early], 'text'), [early, late]);
});

test('blanks and NaN stay last in both directions', () => {
  assert.deepEqual(sorted([null, 1, NaN, 2, ''], 'number'), [1, 2, NaN, null, '']);
  assert.deepEqual(sorted([null, 1, NaN, 2, ''], 'number', 'desc'), [2, 1, NaN, null, '']);
});

test('mixed columns: numbers, text, booleans', () => {
  assert.deepEqual(sorted([true, 'a', 1, false], 'text'), [1, 'a', false, true]);
  assert.deepEqual(sorted([true, 'a', 1, false], 'text', 'desc'), [true, false, 'a', 1]);
  assert.deepEqual(sorted(['soon', '2026-01-05'], 'date'), ['2026-01-05', 'soon']);
});

test('equal values keep their order in both directions', () => {
  const rows = [{ v: 'a', i: 1 }, { v: 'A', i: 2 }, { v: 'a', i: 3 }];
  for (const direction of ['asc', 'desc']) assert.deepEqual(sortBy(rows, (row) => row.v, { type: 'text' }, direction, collator).map((row) => row.i), [1, 2, 3]);
});

test('sortRows: no sort, an unknown column and a sorter of the application', () => {
  const rows = [{ size: 'S' }, { size: 'L' }, { size: 'M' }];
  const order = ['S', 'M', 'L'];
  const columns = [{ key: 'size', type: 'text', read: (row) => row.size, sorter: (a, b) => order.indexOf(a.size) - order.indexOf(b.size) }];
  assert.equal(sortRows(rows, columns, null, collator), rows);
  assert.equal(sortRows(rows, columns, { column: 'gone', direction: 'asc' }, collator), rows);
  assert.deepEqual(sortRows(rows, columns, { column: 'size', direction: 'asc' }, collator).map((row) => row.size), order);
  assert.deepEqual(sortRows(rows, columns, { column: 'size', direction: 'desc' }, collator).map((row) => row.size), [...order].reverse());
  const largeLast = [{ ...columns[0], sorter: (a, b, direction) => ((a.size === 'L') - (b.size === 'L')) * (direction === 'desc' ? -1 : 1) || columns[0].sorter(a, b) }];
  assert.deepEqual(sortRows(rows, largeLast, { column: 'size', direction: 'desc' }, collator).map((row) => row.size), ['M', 'S', 'L']);
  const plain = [{ ...columns[0], sorter: null }];
  assert.deepEqual(sortRows(rows, plain, { column: 'size', direction: 'asc' }, createCollator('ja')).map((row) => row.size), ['L', 'M', 'S']);
  assert.deepEqual(rows.map((row) => row.size), ['S', 'L', 'M']);
});
