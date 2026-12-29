/** Where changes are kept. Whatever goes wrong here, the table keeps working. */
import { version2Keys } from './legacy.js';
import { isRecord } from './util.js';

const VERSION = 3;

/** An adapter that never answers must not hold back the table, nor the settings that come after. */
const LOAD_TIMEOUT = 2000;
const WRITE_TIMEOUT = 10000;

/** Same shape as an application's `storageAdapter`, but it answers at once. */
export const browserStorage = {
  isAvailable() {
    try {
      return Boolean(globalThis.localStorage);
    } catch {
      return false;
    }
  },
  load(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  },
  save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  },
  remove(key) {
    localStorage.removeItem(key);
    return true;
  },
};

const isPromise = (value) => typeof value?.then === 'function';
/** Continue with a value that may or may not be a promise, without making a plain one wait. */
const then = (value, next) => (isPromise(value) ? value.then(next) : next(value));
const within = (ms, promise) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('the storage adapter did not answer.')), ms);
  Promise.resolve(promise).then(resolve, reject).finally(() => clearTimeout(timer));
});

/** JSON has no word for these numbers; as text they are still the same value in a filter. */
const inJSON = (key, value) => (typeof value === 'bigint' || (typeof value === 'number' && !Number.isFinite(value)) ? String(value) : value);

export class Storage {
  #key;
  #version2;
  #adapter;
  #hasWarned = false;
  #writing = null;
  #waiting = null;
  #latest = null;

  /** True from the start of load() until it succeeds: saving by itself might replace good settings that nobody has seen. */
  isUnread = false;

  /**
   * @param {string|null} name null: there is nothing to save under, so nothing is saved
   * @param {object} [adapter]
   * @param {string} [oldName] what version 2 called this table
   */
  constructor(name, adapter, oldName = name) {
    this.#key = name === null ? null : `excelike-table:${name}`;
    this.#version2 = version2Keys(oldName);
    this.#adapter = adapter ?? browserStorage;
  }

  /** What was saved: null for nothing, `{ version2: parts }` if only version 2 saved something. A promise only if the adapter returns one. */
  load() {
    this.isUnread = this.#key !== null;
    const read = () => then(this.#adapter.load(this.#key), (value) => (isRecord(value) ? value : this.#loadVersion2()));
    const seen = (found) => {
      this.isUnread = false;
      return found;
    };
    return this.#attempt(() => then(read(), seen), LOAD_TIMEOUT, () => null);
  }

  /** Both answer with false when it did not work, and never fail. The adapter gets plain JSON data of its own. */
  save(changes) {
    return this.#write(() => this.#adapter.save(this.#key, JSON.parse(JSON.stringify({ version: VERSION, ...changes }, inJSON))));
  }

  remove() {
    const [settings, ...others] = this.#version2;
    return this.#write(() => {
      if (browserStorage.isAvailable()) others.forEach((key) => browserStorage.remove(key));
      const removed = [this.#key, settings].map((key) => this.#adapter.remove(key));
      return removed.some(isPromise) ? Promise.all(removed) : true;
    });
  }

  /** Version 2 gave only its first part to the adapter; the others were always in localStorage. */
  #loadVersion2() {
    const [settings, ...others] = this.#version2;
    return then(this.#adapter.load(settings), (value) => {
      const version2 = [value ?? browserStorage.load(settings), ...others.map(browserStorage.load)];
      return version2.some(isRecord) ? { version2 } : null;
    });
  }

  /** One at a time, so that a slow answer never puts older settings back. Of those that wait only the latest counts. */
  #write(action) {
    // Whoever asks for this has decided that what was there may go.
    this.isUnread = false;
    if (this.#writing) {
      this.#latest = action;
      this.#waiting ??= this.#writing.then(() => {
        this.#waiting = null;
        this.#writing = null;
        return this.#write(this.#latest);
      });
      return this.#waiting;
    }
    const result = this.#attempt(() => then(action(), (answer) => answer !== false), WRITE_TIMEOUT, () => false);
    if (isPromise(result)) {
      this.#writing = result;
      // While one is waiting its turn, a new one has to queue up behind it.
      result.then(() => { if (!this.#waiting) this.#writing = null; });
    }
    return result;
  }

  #attempt(action, limit, fallback) {
    const failed = (error) => {
      if (!this.#hasWarned) console.warn('ExceLikeTable: the settings could not be saved or loaded.', error);
      this.#hasWarned = true;
      return fallback();
    };
    if (this.#key === null) return fallback();
    try {
      if (this.#adapter.isAvailable && !this.#adapter.isAvailable()) return fallback();
      const result = action();
      return isPromise(result) ? within(limit, result).catch(failed) : result;
    } catch (error) {
      return failed(error);
    }
  }
}
