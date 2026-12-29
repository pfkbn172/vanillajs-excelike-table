import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseState, salvageState, STATE_FIELDS } from '../../src/core/state.js';

const plain = (state) => JSON.parse(JSON.stringify(state));

test('parseState completes and checks each part, and leaves out what was not given', () => {
  assert.deepEqual(plain(parseState({ sort: { column: 1 }, widths: { a: 20.4, b: 120.6 }, hidden: ['a', 'a', 1], pageSize: '20', wrapText: 1, filters: { a: ['x'], b: [] } })), {
    sort: { column: '1', direction: 'asc' }, filters: { a: { include: ['x'] } }, widths: { a: 50, b: 121 }, hidden: ['a', '1'], pageSize: 20, wrapText: true,
  });
  assert.deepEqual(parseState({ sort: null }), { sort: null });
  assert.deepEqual(parseState({ unknown: 1, theme: undefined }), {});
});

test('mistakes in the state are explained', () => {
  const cases = [
    [{ sort: 'a' }, /sort must be/], [{ sort: { column: 'a', direction: 'up' } }, /sort direction must be one of asc, desc \(got "up"\)/],
    [{ widths: { a: 'x' } }, /width of "a"/], [{ widths: [] }, /widths must be an object/], [{ filters: new Date() }, /filters must be an object/], [{ pinned: 'a' }, /pinned must be an array/],
    [{ pageSize: 0 }, /pageSize must be/], [{ theme: 'pink' }, /theme must be one of/], [{ fontSize: 12 }, /fontSize/], [{ cellPadding: 'x' }, /cellPadding/], [{ locale: 1 }, /locale/], [{ rules: 1 }, /rules/],
  ];
  for (const [changes, message] of cases) assert.throws(() => parseState(changes), message);
});

test('salvageState keeps every valid piece of damaged data', () => {
  const saved = {
    version: 3, theme: 'pink', fontSize: 'large', sort: { direction: 'up', column: 'a' }, pageSize: -1, pinned: 'x',
    widths: { a: 200, b: 'wide' }, filters: { a: { min: 'x' }, b: ['ok'] },
    rules: [{ column: 'a', value: 1, id: 'r' }, { broken: true }, null],
  };
  const state = plain(salvageState(saved));
  assert.deepEqual(Object.keys(state).sort(), ['filters', 'fontSize', 'rules', 'widths']);
  assert.deepEqual([state.widths, state.filters, state.rules.map(({ id }) => id)], [{ a: 200 }, { b: { include: ['ok'] } }, ['r']]);
});

test('salvageState accepts anything', () => {
  for (const saved of [null, undefined, 1, 'x', [], {}]) assert.deepEqual(salvageState(saved), {});
  const all = Object.fromEntries(STATE_FIELDS.map((name) => [name, Symbol('x')]));
  assert.deepEqual(Object.keys(salvageState(all)), ['wrapText']);
});
