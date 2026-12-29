import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clamp, clone, dict, fail, guard, isObject, isRecord, memo, own } from '../../src/core/util.js';

test('isObject and isRecord tell objects, arrays and null apart', () => {
  assert.deepEqual([{}, [], null, 'a', undefined].map(isObject), [true, true, false, false, false]);
  assert.deepEqual([{}, [], null, 'a', undefined].map(isRecord), [true, false, false, false, false]);
});

test('clamp keeps a value inside its limits', () => {
  assert.deepEqual([-1, 0, 5, 10, 11].map((value) => clamp(value, 0, 10)), [0, 0, 5, 10, 10]);
});

test('dict treats the names of Object.prototype as ordinary keys', () => {
  const table = dict([['__proto__', 1], ['constructor', 2]]);
  assert.equal(table.toString, undefined);
  assert.deepEqual(Object.entries(table), [['__proto__', 1], ['constructor', 2]]);
  assert.ok(own({ a: 1 }, 'a') && !own({}, 'toString'));
});

test('fail names the library', () => assert.throws(() => fail('no.'), { name: 'TypeError', message: 'ExceLikeTable: no.' }));

test('memo computes again only when an argument changed', () => {
  let calls = 0;
  const add = memo((a, b) => { calls++; return a + b; });
  assert.deepEqual([add(1, 2), add(1, 2), add(NaN, 1), add(NaN, 1), add(1, 2)], [3, 3, NaN, NaN, 3]);
  assert.equal(calls, 3);
});

test('guard reports an error of the application once and carries on', (t) => {
  const error = t.mock.method(console, 'error', () => {});
  const safe = guard((value) => { if (value < 0) throw new Error('negative'); return value; }, () => 0, 'format');
  assert.deepEqual([safe(1), safe(-1), safe(-2), safe(2)], [1, 0, 0, 2]);
  assert.equal(error.mock.callCount(), 1);
  assert.match(error.mock.calls[0].arguments[0], /format threw an error/);
});

test('clone copies plain data deeply', () => {
  const date = new Date(2026, 0, 5);
  const source = { list: [1, { a: 1 }], date, map: new Map([['k', { b: 1 }]]), set: new Set([1]), none: null, bare: Object.create(null) };
  const copy = clone(source);
  assert.deepEqual(copy, source);
  copy.list[1].a = 2;
  copy.date.setFullYear(1999);
  copy.map.get('k').b = 2;
  copy.set.add(2);
  assert.deepEqual([source.list[1].a, date.getFullYear(), source.map.get('k').b, source.set.size], [1, 2026, 1, 1]);
});

test('clone keeps functions and class instances, and survives cycles and "__proto__" keys', () => {
  class Money {}
  const source = { money: new Money(), run() {} };
  source.self = source;
  const copy = clone(source);
  assert.equal(copy.money, source.money);
  assert.equal(copy.run, source.run);
  assert.equal(copy.self, copy);
  const hostile = clone(JSON.parse('{"__proto__": {"admin": true}}'));
  assert.equal(hostile.admin, undefined);
  assert.ok(Object.hasOwn(hostile, '__proto__'));
});
