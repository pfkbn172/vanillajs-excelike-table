import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeDefinitions } from '../../src/core/column.js';
import { createColumns, createView } from '../../src/core/view.js';

const rows = [3, 1, 2, 5, 4].map((n) => ({ n, name: `n${n}` }));
const defaults = { sortable: true, filterable: true, resizable: true };
const state = { locale: 'en', filters: {}, sort: null, hidden: [], pinned: [], rules: [], pageSize: 2 };
/** As the table does it: columns first, then what is on screen. */
const create = () => {
  const resolve = createColumns();
  const view = createView();
  const cells = new Map(['n', 'name'].map((key) => [key, { text: (row) => String(row[key]) }]));
  return ({ definitions = null, ...input }) => {
    const columns = resolve(input.rows, definitions, defaults);
    return { columns, ...view({ ...input, columns, cells }) };
  };
};
const input = { rows, state, page: 1, paged: true };
const numbers = (list) => list.map((row) => row.n);

test('filter, sort and page follow one another', () => {
  const result = create()({ ...input, state: { ...state, filters: { n: { exclude: [5] } }, sort: { column: 'n', direction: 'desc' } }, page: 2 });
  assert.deepEqual([numbers(result.sorted), numbers(result.pageRows), result.pages, result.page], [[4, 3, 2, 1], [2, 1], 2, 2]);
  assert.deepEqual(result.columns.map((column) => [column.key, column.type]), [['n', 'number'], ['name', 'text']]);
});

test('a page that does not exist becomes the nearest one; without pages all rows are shown', () => {
  const view = create();
  assert.deepEqual([view({ ...input, page: 99 }).page, view({ ...input, page: 0 }).page, view({ ...input, rows: [] }).pages], [3, 1, 1]);
  assert.deepEqual([view({ ...input, paged: false }).pageRows.length, view({ ...input, paged: false }).pages], [5, 1]);
});

test('only what changed is computed again', () => {
  const view = create();
  const first = view(input);
  const turned = view({ ...input, page: 2 });
  assert.equal(turned.sorted, first.sorted);
  assert.equal(turned.columns, first.columns);
  const fresh = view({ ...input, rows: rows.map((row) => ({ ...row })) });
  assert.equal(fresh.columns, first.columns);
  assert.notEqual(fresh.sorted, first.sorted);
});

test('definitions of the application, hidden columns and rules', () => {
  const definitions = normalizeDefinitions([{ key: 'name' }, { key: 'n' }]);
  const rule = { column: 'n', operator: 'equals', value: '3', applyTo: 'cell', format: { bold: true } };
  const { visible, paint } = create()({ ...input, definitions, state: { ...state, hidden: ['name'], rules: [rule] } });
  assert.deepEqual(visible.map((column) => column.key), ['n']);
  assert.deepEqual(paint(rows[0])('n'), { bold: true });
});
