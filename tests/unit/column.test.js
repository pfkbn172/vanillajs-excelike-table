import assert from 'node:assert/strict';
import { test } from 'node:test';
import { columnWidths, DEFAULT_WIDTH, keysOf, MIN_WIDTH, missingKeys, normalizeDefinitions, resolveColumns, typesOf, visibleColumns } from '../../src/core/column.js';

const ON = { sortable: true, filterable: true, resizable: true };
const build = (definitions, rows = [], defaults = ON) => {
  const normalized = normalizeDefinitions(definitions);
  return resolveColumns(normalized, typesOf(normalized, rows), defaults);
};

test('a definition needs only a key', () => {
  const [column] = build([{ key: 'name' }]);
  assert.equal(column.title, 'name');
  assert.equal(column.width, DEFAULT_WIDTH);
  assert.equal(column.type, 'text');
  assert.ok(column.sortable && column.filterable && column.resizable && column.hideable && column.grow);
  assert.equal(build(['name'])[0].key, 'name');
  assert.equal(build([{ dataIndex: 0 }])[0].key, '0');
});

test('key names the column, dataIndex names the value', () => {
  const [column] = build([{ key: 'total', dataIndex: 'price' }]);
  assert.equal(column.read({ price: 5, total: 9 }), 5);
});

test('mistakes in columns are explained', () => {
  const cases = [
    ['x', /columns must be an array/],
    [[{ title: 'x' }], /columns\[0\] needs a key/],
    [[{ key: 'a' }, { key: 'a' }], /"a" twice/],
    [[{ key: 'a', type: 'money' }], /column "a": type must be one of text, number, date, boolean \(got "money"\)/],
    [[{ key: 'a', filterType: 'x' }], /filterType must be one of/],
    [[{ key: 'a', align: 'top' }], /align must be one of/],
    [[{ key: 'a', render: '<b>' }], /render must be a function/],
    [[['a', 'b']], /columns\[0\] must be an object or a key/],
    [[{ key: 'a', width: '20%' }], /column "a": width must be a number of px \(got "20%"\)/],
    [[{ key: 'a', width: 0 }], /width must be/],
  ];
  for (const [columns, message] of cases) assert.throws(() => normalizeDefinitions(columns), message);
});

test('type: declared, from filterType, or from the values', () => {
  const rows = [{ a: 1, b: 1, c: 1, d: '2026-01-05' }];
  const columns = build([{ key: 'a', type: 'text' }, { key: 'b', filterType: 'date-hierarchy' }, { key: 'c', filterType: 'text' }, { key: 'd' }], rows);
  assert.deepEqual(columns.map((column) => column.type), ['text', 'date', 'number', 'date']);
  assert.deepEqual(columns.map((column) => column.declared), [true, true, false, false]);
  assert.deepEqual(columns.map((column) => column.hasRange), [false, true, false, true]);
  assert.deepEqual(columns.map((column) => column.align), ['left', 'left', 'right', 'left']);
});

test('the switches of a column win over those of the table', () => {
  const columns = build([{ key: 'a', sortable: true }, { key: 'b' }, { key: 'c', filterable: false }], [], { ...ON, sortable: false });
  assert.deepEqual(columns.map((column) => column.sortable), [true, false, false]);
  assert.deepEqual(columns.map((column) => column.filterable), [true, true, false]);
});

test('functions of the application that throw do not stop the table', (t) => {
  t.mock.method(console, 'error', () => {});
  const boom = () => { throw new Error('boom'); };
  const [column] = build([{ key: 'a', sorter: boom, onFilter: boom }]);
  assert.equal(column.sorter({}, {}), 0);
  assert.equal(column.onFilter(1, {}), true);
});

test('keysOf lists the keys of all rows in the order they appear', () => {
  assert.deepEqual(keysOf([{ a: 1 }, { b: 1, a: 2 }]), ['a', 'b']);
});

test('visibleColumns puts pinned columns first', () => {
  const columns = build(['a', 'b', 'c', 'd']);
  assert.deepEqual(visibleColumns(columns, ['b'], ['d', 'b']).map((column) => column.key), ['d', 'a', 'c']);
});

test('free space goes to columns without a width of their own, to the last pixel', () => {
  const columns = build([{ key: 'a', width: 100 }, 'b', 'c', { key: 'd', width: 10 }]);
  const widths = columnWidths(columns, {}, true, 601);
  assert.equal(widths.get('a'), 100);
  assert.equal(widths.get('d'), MIN_WIDTH);
  assert.equal([...widths.values()].reduce((sum, width) => sum + width), 601);
});

test('after a person resized a column, every other column keeps its width', () => {
  const columns = build(['a', 'b', 'c']);
  assert.deepEqual([...columnWidths(columns, { b: 300 }, true, 5000).values()], [150, 300, 150]);
});

test('nothing is stretched without fill, without space, or when no column may grow', () => {
  const columns = build(['a', 'b']);
  assert.deepEqual([...columnWidths(columns, {}, false, 5000).values()], [150, 150]);
  assert.deepEqual([...columnWidths(columns, {}, true, 200).values()], [150, 150]);
  assert.deepEqual([...columnWidths(build([{ key: 'a', grow: false }]), {}, true, 900).values()], [150]);
});

test('width: a number, or text with one', () => {
  assert.deepEqual([120, '120', '120px', 10, null, ''].map((width) => normalizeDefinitions([{ key: 'a', width }])[0].width), [120, 120, 120, MIN_WIDTH, DEFAULT_WIDTH, DEFAULT_WIDTH]);
});

test('probable mistakes are pointed out once', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  normalizeDefinitions([{ key: 'a', sortble: false }]);
  normalizeDefinitions([{ key: 'a', sortble: false }]);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /column "a": "sortble" is not a known property/);
  const definitions = normalizeDefinitions(['name', 'nmae', { key: 'made', render: () => '' }, { key: 'x', dataIndex: 'name' }]);
  assert.deepEqual(missingKeys(definitions, [{}, { name: undefined }]), ['nmae']);
});
