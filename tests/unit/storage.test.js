import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, test } from 'node:test';
import { browserStorage, Storage } from '../../src/core/storage.js';

/** A stand-in for localStorage with only what the library uses. */
class MemoryStorage {
  items = new Map();
  getItem(key) { return this.items.get(key) ?? null; }
  setItem(key, value) { this.items.set(key, value); }
  removeItem(key) { this.items.delete(key); }
}

/** What version 2.4.0 left in localStorage for a table named "people": copied from a browser, not written by hand. */
const VERSION2 = JSON.parse(readFileSync(new URL('../fixtures/version2.json', import.meta.url), 'utf8'));
const useVersion2 = () => Object.entries(VERSION2).forEach(([key, value]) => localStorage.setItem(key, JSON.stringify(value)));

/** An adapter whose answers wait until they are asked for. */
function slowAdapter() {
  const calls = [];
  const call = (name) => (key, value) => new Promise((resolve, reject) => { calls.push({ name, key, value, resolve, reject }); });
  return { calls, adapter: { load: call('load'), save: call('save'), remove: call('remove') } };
}
const turn = () => new Promise((resolve) => { setImmediate(resolve); });

const define = (descriptor) => Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...descriptor });
const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
beforeEach(() => define({ value: new MemoryStorage() }));
afterEach(() => (original ? Object.defineProperty(globalThis, 'localStorage', original) : delete globalThis.localStorage));

test('saves, loads at once and removes', () => {
  const storage = new Storage('t');
  assert.equal(storage.load(), null);
  assert.equal(storage.save({ theme: 'dark' }), true);
  assert.deepEqual(storage.load(), { version: 3, theme: 'dark' });
  assert.equal(new Storage('other').load(), null);
  assert.equal(storage.remove(), true);
  assert.equal(storage.load(), null);
});

test('without an id nothing is saved', () => {
  const storage = new Storage(null);
  assert.deepEqual([storage.save({}), storage.load(), storage.remove()], [false, null, false]);
  assert.equal(localStorage.items.size, 0);
});

test('damaged data counts as none', () => {
  localStorage.setItem('excelike-table:t', '{oops');
  assert.equal(new Storage('t').load(), null);
});

test('storage that is blocked or full never throws and warns once', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  const storage = new Storage('t');
  assert.deepEqual([storage.save({}), storage.save({})], [false, false]);
  assert.equal(warn.mock.callCount(), 1);
  define({ get() { throw new Error('SecurityError'); } });
  assert.equal(browserStorage.isAvailable(), false);
  assert.deepEqual([storage.save({}), storage.load()], [false, null]);
});

test('an adapter of the application may answer later', async () => {
  const items = new Map();
  const asked = [];
  const adapter = {
    load: async (key) => { asked.push(key); return items.get(key); },
    save: async (key, value) => { items.set(key, value); },
    remove: async (key) => items.delete(key),
  };
  const storage = new Storage('t', adapter);
  assert.equal(await storage.load(), null);
  assert.deepEqual(asked, ['excelike-table:t', 'excelike_table_t'], 'only the two keys an application can know about');
  assert.equal(await storage.save({ theme: 'dark' }), true, 'an adapter need not return anything');
  assert.deepEqual(await storage.load(), { version: 3, theme: 'dark' });
  assert.equal(await storage.remove(), true);
  assert.equal(items.size, 0);
});

test('an adapter that fails or never answers does not hold back the table', async (t) => {
  t.mock.method(console, 'warn', () => {});
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const failing = new Storage('t', { load: async () => { throw new Error('offline'); }, save: async () => { throw new Error('offline'); }, remove: async () => false });
  assert.equal(failing.isUnread, false);
  assert.equal(await failing.load(), null);
  assert.equal(failing.isUnread, true, 'nobody knows what is there, so it must not be replaced');
  assert.equal(await failing.save({}), false);
  const silent = new Storage('t', { load: () => new Promise(() => {}), save() {}, remove() {} });
  const loaded = silent.load();
  t.mock.timers.tick(2000);
  assert.equal(await loaded, null);
  assert.equal(silent.isUnread, true);
});

test('writes go out one at a time, and of those that wait only the latest', async () => {
  const { calls, adapter } = slowAdapter();
  const storage = new Storage('t', adapter);
  const first = storage.save({ n: 1 });
  const second = storage.save({ n: 2 });
  const third = storage.save({ n: 3 });
  assert.equal(calls.length, 1);
  calls[0].resolve(true);
  assert.equal(await first, true);
  await turn();
  assert.deepEqual(calls.map(({ value }) => value.n), [1, 3]);
  const removed = storage.remove();
  calls[1].resolve(true);
  assert.deepEqual(await Promise.all([second, third]), [true, true]);
  await turn();
  assert.deepEqual(calls.slice(2).map(({ name, key }) => [name, key]), [['remove', 'excelike-table:t'], ['remove', 'excelike_table_t']]);
  calls.slice(2).forEach(({ resolve }) => resolve());
  assert.equal(await removed, true);
});

test('a write that fails does not stop the next one', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { calls, adapter } = slowAdapter();
  const storage = new Storage('t', adapter);
  const first = storage.save({ n: 1 });
  const second = storage.save({ n: 2 });
  calls[0].reject(new Error('offline'));
  assert.equal(await first, false);
  await turn();
  calls[1].resolve(false);
  assert.equal(await second, false);
});

test('settings of version 2 are found, also under another name and with an adapter, and removed by a reset', async () => {
  useVersion2();
  const { version2 } = new Storage('/page#people', undefined, 'people').load();
  assert.deepEqual(version2, [VERSION2.excelike_table_people, VERSION2['excelike-table-people-state'], VERSION2['excelike-table-theme-people'], null]);
  const elsewhere = new Storage('people', { load: async () => null, save() {}, remove() {} });
  assert.deepEqual((await elsewhere.load()).version2, version2);
  assert.equal(new Storage('people').remove(), true);
  assert.equal(localStorage.items.size, 0);
});

test('a write that is asked for the moment another one ends still waits behind the one before it', async () => {
  const { calls, adapter } = slowAdapter();
  const storage = new Storage('t', adapter);
  const first = storage.save({ n: 1 });
  storage.save({ n: 2 });
  first.then(() => storage.save({ n: 3 }));
  for (let i = 0; i < 3; i++) {
    calls.forEach(({ resolve }) => resolve());
    await turn();
  }
  assert.equal(calls.at(-1).value.n, 3);
});

test('what was not seen is safe until it has been read or given up', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { calls, adapter } = slowAdapter();
  const storage = new Storage('t', adapter);
  const failed = storage.load();
  assert.equal(storage.isUnread, true, 'on its way');
  calls[0].reject(new Error('offline'));
  await failed;
  const again = storage.load();
  assert.equal(storage.isUnread, true, 'a second try');
  calls[1].resolve({ theme: 'dark' });
  await again;
  assert.equal(storage.isUnread, false);
  const late = storage.load();
  storage.remove();
  calls[2].reject(new Error('offline'));
  await late;
  assert.equal(storage.isUnread, false, 'removed: there is nothing left to protect');
});

test('an adapter gets plain JSON data of its own', () => {
  const saved = [];
  const filters = { a: { include: [5n, NaN, 1] } };
  new Storage('t', { load() {}, save: (key, value) => { saved.push(value); }, remove() {} }).save({ filters });
  assert.deepEqual(saved, [{ version: 3, filters: { a: { include: ['5', 'NaN', 1] } } }]);
  assert.notEqual(saved[0].filters, filters);
});
