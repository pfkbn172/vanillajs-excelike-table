import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inferType, isBlank, readTyped, textOf, toNumber, writeTyped } from '../../src/core/value.js';

const typeOf = (values) => inferType(values, (value) => value);

test('blank is what has nothing to show', () => {
  for (const value of [null, undefined, '', [], new Date(NaN)]) assert.ok(isBlank(value));
  for (const value of [0, false, ' ', NaN, [0], {}, new Date(0)]) assert.ok(!isBlank(value), String(value));
});

test('text is a number only when written as a plain one', () => {
  for (const [text, number] of [['12', 12], ['-1.5', -1.5], ['1e3', 1000], ['0', 0]]) assert.equal(toNumber(text), number);
  for (const value of ['007', '1,000', '¥5', '', ' 1', '+1', '1.', null, true]) assert.ok(Number.isNaN(toNumber(value)), String(value));
});

test('text too long for a number stays text, so that no digit is lost', () => {
  assert.equal(toNumber('9007199254740991'), 9007199254740991);
  for (const text of ['4111111111111111111', '-12345678901234567']) assert.ok(Number.isNaN(toNumber(text)), text);
  assert.equal(toNumber('0.12345678901234567890'), 0.12345678901234568);
});

test('a typed number is read with the decimal sign of the language', () => {
  const cases = [
    ['de', '1,5', 1.5], ['de', '1.234,5', 1234.5], ['de', '1.234', 1234], ['de', '1.5', 1.5], ['de', '-1.234.567', -1234567],
    ['fr', '1 234,5', 1234.5], ['en', '1,234.5', 1234.5], ['ja', '１，２３４', 1234], ['de-CH', "1'234.5", 1234.5],
  ];
  for (const [language, text, number] of cases) assert.equal(readTyped(text, language), number, `${language} ${text}`);
  for (const text of ['', 'abc', '1,5,5']) assert.ok(Number.isNaN(readTyped(text, 'de')), text);
  for (const [text, number] of [['0.125', 0.125], ['−5', -5]]) assert.equal(readTyped(text, 'de'), number, text);
  for (const language of ['en', 'ja', 'de', 'fr', 'de-CH', 'sv', 'nb', 'fi', 'he', 'ar', 'ar-EG', 'fa', 'ur', 'hi', 'mr', 'bn', 'ne', 'my']) {
    for (const number of [0, 0.1, 1.234, -5, 1234.5, 1e21, 1e-7]) assert.equal(readTyped(writeTyped(number, language), language), number, `${language} ${number}`);
  }
});

test('a declared number may have separators, currency and full-width digits', () => {
  for (const [text, number] of [['1,000', 1000], ['¥1,000', 1000], ['１２．５', 12.5], ['50%', 50], ['007', 7], ['+.5', 0.5], ['−1,000', -1000], ["1'000", 1000]]) assert.equal(toNumber(text, true), number, text);
  for (const text of ['', 'abc', '1-2']) assert.ok(Number.isNaN(toNumber(text, true)), text);
});

test('textOf gives readable text for any value', () => {
  const cycle = {};
  cycle.self = cycle;
  const cases = [[null, ''], [0, '0'], [false, 'false'], [[1, null, 'a'], '1, , a'], [{ a: 1 }, '{"a":1}'], [cycle, ''], [new Date(2026, 0, 5), '2026-01-05'], [10n, '10']];
  for (const [value, text] of cases) assert.equal(textOf(value), text);
});

test('the type of a column is what more than half of its values are; blanks do not count', () => {
  assert.equal(typeOf([null, '', 1, '2']), 'number');
  assert.equal(typeOf(['x', 1, 2]), 'number');
  assert.equal(typeOf(['x', 1]), 'text');
  assert.equal(typeOf(['2026-01-05', new Date()]), 'date');
  assert.equal(typeOf([true, false]), 'boolean');
  assert.equal(typeOf(['001', '002']), 'text');
  assert.equal(typeOf([]), 'text');
  assert.equal(typeOf([...Array(1000).fill(1), ...Array(5000).fill('x')]), 'number');
});
