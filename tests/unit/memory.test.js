import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createMemory } from '../../src/core/memory.js';

const VERSION2 = JSON.parse(readFileSync(new URL('../fixtures/version2.json', import.meta.url), 'utf8'));
const MENU = ['clearFilters', 'columns', 'rules', 'csv', 'wrapText', 'fontSize', 'cellPadding', 'theme', 'language', 'reset'];
const FEATURES = { persist: true, menu: MENU, paging: { showSizeChanger: true }, defaults: { sortable: true, filterable: true, resizable: true } };
const INITIAL = { sort: null, filters: {}, widths: {}, hidden: [], pinned: [], locale: 'en' };
const column = (key, more) => ({ key, type: 'text', width: 150, sortable: true, filterable: true, resizable: true, hideable: true, ...more });
const plain = (value) => JSON.parse(JSON.stringify(value));
const include = (...values) => ({ include: values });

test('everything that people can change is kept, whether the columns are known yet or not', () => {
  const memory = createMemory(FEATURES);
  const changes = { sort: { column: 'a', direction: 'asc' }, filters: { a: include(1) }, widths: { a: 99 }, hidden: ['a'], pinned: ['a'], pageSize: 20, theme: 'dark', locale: 'ja', rules: [] };
  for (const columns of [[column('a')], []]) {
    assert.deepEqual(plain(memory.keep(changes, columns)), changes);
    assert.deepEqual(Object.keys(memory.restore({ version: 3, ...changes }, columns, INITIAL)).sort(), Object.keys(changes).sort());
  }
});

test('a part that people cannot change is neither kept nor brought back', () => {
  const nothing = createMemory({ persist: true, menu: [], paging: null, defaults: { sortable: false, filterable: false, resizable: false } });
  const changes = { sort: { column: 'a', direction: 'asc' }, filters: { a: include(1) }, widths: { a: 99 }, hidden: ['a'], pinned: ['a'], pageSize: 20, theme: 'dark', locale: 'ja', wrapText: true };
  assert.deepEqual(nothing.keep(changes, []), {});
  assert.deepEqual(nothing.restore(changes, [], INITIAL), {});
  const off = { sortable: false, filterable: false, resizable: false };
  assert.deepEqual(createMemory(FEATURES).keep({ sort: changes.sort, filters: changes.filters, widths: changes.widths }, [column('a', off)]), {});
});

test('column by column: what is fixed stays as the application set it', () => {
  const memory = createMemory(FEATURES);
  const columns = [column('open'), column('fixed', { sortable: false, filterable: false, resizable: false, hideable: false })];
  const initial = { ...INITIAL, filters: { fixed: include('mine') }, hidden: ['fixed'] };
  const saved = { sort: { column: 'fixed', direction: 'asc' }, filters: { open: include(1), fixed: include(2), later: include(3) }, widths: { open: 80, fixed: 90 }, hidden: ['open'] };
  assert.deepEqual(plain(memory.restore(saved, columns, initial)), {
    filters: { fixed: include('mine'), open: include(1), later: include(3) }, widths: { open: 80 }, hidden: ['fixed', 'open'],
  });
  assert.deepEqual(plain(memory.keep({ ...saved, hidden: ['fixed', 'open'] }, columns)), { filters: { open: include(1), later: include(3) }, widths: { open: 80 }, hidden: ['open'] });
  assert.deepEqual(memory.keep({ sort: null }, columns), { sort: null });
});

test('a list of parts is taken literally', () => {
  const memory = createMemory({ ...FEATURES, menu: [], persist: ['filters', 'theme'] });
  assert.deepEqual(plain(memory.keep({ filters: { a: include(1) }, theme: 'dark', sort: null }, [column('a', { filterable: false })])), { filters: { a: include(1) }, theme: 'dark' });
});

test('a language without texts is not brought back; "ja-JP" is "ja"', () => {
  const memory = createMemory(FEATURES);
  assert.deepEqual(['ja-JP', 'xx', 5].map((locale) => memory.restore({ locale }, [], INITIAL).locale), ['ja', 'en', undefined]);
});

test('real settings of version 2.4.0', () => {
  const columns = [column('id', { type: 'number' }), column('city'), column('price', { type: 'number' }), column('day', { type: 'date' }), column('memo')];
  const saved = { version2: [VERSION2.excelike_table_people, VERSION2['excelike-table-people-state'], VERSION2['excelike-table-theme-people'], null] };
  assert.deepEqual(plain(createMemory(FEATURES).restore(saved, columns, INITIAL)), {
    sort: { column: 'id', direction: 'asc' }, filters: { city: include('Tokyo', 'Osaka') }, widths: { city: 222 }, pinned: ['id'], hidden: ['memo'],
    pageSize: 20, fontSize: 'large', cellPadding: 'wide', locale: 'ja', theme: 'ocean',
  });
});

test('the other kinds of version 2 settings', () => {
  const columns = [column('name'), column('day', { type: 'date' }), column('price', { type: 'number' })];
  const settings = { fontSize: 'medium', filters: { name: ['a'], day: ['2026', '2026-Jan'] } };
  const state = {
    columnState: { pinned: ['name'] },
    filterState: { rangeFilters: { price: { min: 1, max: 5 } }, rangeIncludeBlanks: { price: false }, dateRangeFilters: { day: { startDate: '2026-01-05', endDate: null } } },
  };
  const rules = { rules: [{ id: 'b', priority: 2, column: 'name', value: 1 }, { id: 'a', priority: 1, column: 'name', value: 1 }, { id: 'off', enabled: false }] };
  const restored = plain(createMemory(FEATURES).restore({ version2: [settings, state, null, rules] }, columns, INITIAL));
  assert.deepEqual(restored.filters, { name: include('a'), price: { min: 1, max: 5, blanks: false }, day: { from: '2026-01-05', blanks: true } });
  assert.deepEqual([restored.pinned, restored.rules.map(({ id }) => id), restored.fontSize], [['name'], ['a', 'b'], undefined]);
});

test('version 2: widths wait for the columns, and no filter is not "no filters"', () => {
  const memory = createMemory(FEATURES);
  const settings = [{ columnWidths: { city: 222, id: 150 } }, null, { preset: 'dark' }, null];
  assert.deepEqual(plain(memory.restore({ version2: settings }, [], INITIAL)), { widths: { city: 222, id: 150 }, theme: 'dark' });
  assert.deepEqual(plain(memory.restore({ version2: settings }, [column('id'), column('city')], INITIAL)), { widths: { city: 222 }, theme: 'dark' });
});

test('a fixed column that filled the free space keeps its width', () => {
  const columns = [column('a'), column('fills', { resizable: false, grow: true }), column('fixed', { resizable: false, grow: false })];
  assert.deepEqual(plain(createMemory(FEATURES).keep({ widths: { a: 80, fills: 300, fixed: 90 } }, columns)), { widths: { a: 80, fills: 300 } });
});
