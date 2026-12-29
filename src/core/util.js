/** Small helpers shared by every module. Nothing here knows about the page. */

export const isObject = (value) => value !== null && typeof value === 'object';
export const isRecord = (value) => isObject(value) && !Array.isArray(value);
export const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
export const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/** A lookup table without a prototype: "constructor" and "__proto__" are ordinary keys. */
export function dict(entries = []) {
  const table = Object.create(null);
  for (const [key, value] of entries) table[key] = value;
  return table;
}

/** Stop with a message that says what is wrong with the caller's input. */
export function fail(message) {
  throw new TypeError(`ExceLikeTable: ${message}`);
}

const warned = new Set();

/** Point out what is probably a mistake of the caller, once per page. */
export function warn(message) {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(`ExceLikeTable: ${message}`);
}

/** Remember the last result; compute again only when an argument is a different object or value. */
export function memo(compute) {
  let last;
  let result;
  return (...args) => {
    if (!last || args.some((arg, i) => !Object.is(arg, last[i]))) {
      result = compute(...args);
      last = args;
    }
    return result;
  };
}

/** Wrap a function supplied by the application: if it throws, report it once and use the fallback. */
export function guard(fn, fallback, name) {
  let reported = false;
  return (...args) => {
    try {
      return fn(...args);
    } catch (error) {
      if (!reported) console.error(`ExceLikeTable: ${name} threw an error.`, error);
      reported = true;
      return fallback(...args);
    }
  };
}

/** Deep copy of plain data. Functions and class instances are kept as they are. */
export function clone(value, seen = new Map()) {
  if (!isObject(value)) return value;
  if (seen.has(value)) return seen.get(value);
  if (value instanceof Date) return new Date(value.getTime());
  const remember = (copy) => {
    seen.set(value, copy);
    return copy;
  };
  if (Array.isArray(value)) {
    const copy = remember([]);
    for (const item of value) copy.push(clone(item, seen));
    return copy;
  }
  if (value instanceof Map) {
    const copy = remember(new Map());
    for (const [key, item] of value) copy.set(key, clone(item, seen));
    return copy;
  }
  if (value instanceof Set) {
    const copy = remember(new Set());
    for (const item of value) copy.add(clone(item, seen));
    return copy;
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;
  const copy = remember(Object.create(prototype));
  for (const key of Object.keys(value)) {
    Object.defineProperty(copy, key, { value: clone(value[key], seen), writable: true, enumerable: true, configurable: true });
  }
  return copy;
}
