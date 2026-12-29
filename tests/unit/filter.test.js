import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterRows, keyOf, listValues, normalizeFilter, publicFilter } from '../../src/core/filter.js';
import { createCollator } from '../../src/core/sort.js';

const column = (key, type = 'text', more = {}) => ({ key, type, declared: false, read: (row) => row[key], ...more });
const pick = (filter, values, type, more) => filterRows(values.map((v) => ({ v })), [column('v', type, more)], { v: normalizeFilter(filter) }).map((row) => row.v);

test('normalizeFilter accepts the short forms', () => {
  assert.deepEqual(normalizeFilter(['a', '']), { include: ['a', null] });
  assert.deepEqual(normalizeFilter('a'), { include: ['a'] });
  assert.deepEqual(normalizeFilter({ exclude: ['a', undefined] }), { exclude: ['a', null] });
  assert.deepEqual(normalizeFilter({ min: '1,000' }), { min: 1000, blanks: false });
  assert.deepEqual(normalizeFilter({ from: '2026/1/5', to: null, blanks: true }), { from: '2026-01-05', blanks: true });
});

test('a filter that filters nothing becomes null', () => {
  for (const input of [null, undefined, '', [], { include: [] }, { exclude: [] }, { min: null, max: '' }, { blanks: true }]) assert.equal(normalizeFilter(input), null);
});

test('mistakes in a filter are explained', () => {
  assert.throws(() => normalizeFilter({ include: 'a' }), /"include" must be an array/);
  assert.throws(() => normalizeFilter({ min: 'abc' }), /filter "min" is not valid \(got "abc"\)/);
  assert.throws(() => normalizeFilter({ to: '2026-02-30' }), /filter "to" is not valid/);
  assert.throws(() => normalizeFilter({ minimum: 1 }), /a filter must be/);
});

test('publicFilter returns copies', () => {
  const filter = { include: ['a'] };
  publicFilter(filter).push('b');
  assert.deepEqual(filter, { include: ['a'] });
  assert.deepEqual(publicFilter({ exclude: ['a'] }), { exclude: ['a'] });
  assert.deepEqual(publicFilter({ min: 1, blanks: false }), { min: 1, blanks: false });
});

test('values: chosen, all but, and blanks', () => {
  assert.deepEqual(pick(['a', null], ['a', 'b', '', null, undefined]), ['a', '', null, undefined]);
  assert.deepEqual(pick({ exclude: ['a'] }, ['a', 'b', null]), ['b', null]);
  assert.deepEqual(pick([1], [1, '1', 2], 'number'), [1, '1']);
});

test('ranges include both ends; blanks only when asked for', () => {
  assert.deepEqual(pick({ min: 1, max: 3 }, [0, 1, '2', 3, 4, null, 'x', NaN], 'number'), [1, '2', 3]);
  assert.deepEqual(pick({ min: 2, blanks: true }, [1, 2, null, ''], 'number'), [2, null, '']);
  assert.deepEqual(pick({ from: '2026-01-05', to: '2026-01-06' }, ['2026-01-04', '2026/1/5', '2026-01-06T23:59', '2026-01-07', null, 'x'], 'date'), ['2026/1/5', '2026-01-06T23:59']);
  assert.deepEqual(pick({ to: '2026-01-05' }, ['1999-01-01', '2027-01-01'], 'date'), ['1999-01-01']);
  assert.deepEqual(pick({ from: '2026-01-05' }, ['1999-01-01', '2027-01-01'], 'date'), ['2027-01-01']);
});

test('days that are written differently are the same value', () => {
  const dates = column('v', 'date');
  assert.equal(keyOf(dates, '2026/1/5'), keyOf(dates, new Date(2026, 0, 5, 9)));
  assert.equal(keyOf(dates, 'soon'), 'soon');
  assert.equal(keyOf(dates, ''), null);
});

test('onFilter of the application decides, also for "all but"', () => {
  const onFilter = (value, row) => row.v?.startsWith(value) ?? false;
  assert.deepEqual(pick(['a'], ['apple', 'banana'], 'text', { onFilter }), ['apple']);
  assert.deepEqual(pick({ exclude: ['apple'] }, ['apple', 'banana'], 'text', { onFilter }), ['banana']);
});

test('filters of several columns are combined; one can be left out', () => {
  const rows = [{ a: 1, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 2 }];
  const columns = [column('a', 'number'), column('b', 'number')];
  const filters = { a: { include: [1] }, b: { include: [2] }, gone: { include: [1] } };
  assert.deepEqual(filterRows(rows, columns, filters), [rows[1]]);
  assert.deepEqual(filterRows(rows, columns, filters, 'b'), [rows[0], rows[1]]);
  assert.equal(filterRows(rows, columns, {}), rows);
});

test('listValues: each value once with its count, sorted, blank last', () => {
  const rows = ['b', null, 'a', 'b', ''].map((v) => ({ v }));
  assert.deepEqual(listValues(column('v'), rows, createCollator('en')).map(({ value, count }) => [value, count]), [['a', 1], ['b', 2], [null, 2]]);
  const days = ['2026/1/5', '2026-01-05'].map((v) => ({ v }));
  assert.deepEqual(listValues(column('v', 'date'), days, createCollator('en')).map(({ value, count }) => [value, count]), [['2026-01-05', 2]]);
});

test('upper and lower case are the same value, as in Excel', () => {
  assert.deepEqual(pick(['TOKYO'], ['Tokyo', 'tokyo', 'Osaka'], 'text'), ['Tokyo', 'tokyo']);
  const values = listValues(column('v'), ['b', 'Apple', 'apple'].map((v) => ({ v })), createCollator('en'));
  assert.deepEqual(values.map(({ value, count }) => [value, count]), [['Apple', 2], ['b', 1]]);
});
