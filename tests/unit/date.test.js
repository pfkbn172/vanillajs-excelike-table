import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateText, toDate, toDay } from '../../src/core/date.js';

test('reads the ways a day is usually written', () => {
  for (const text of ['2026-01-05', '2026/1/5', '2026.1.5', '2026年1月5日', ' 2026-01-05 ', '2026-01-05T23:59', '2026/1/5 0:00:00']) assert.equal(toDay(text), '2026-01-05', text);
});

test('a day is the local day, also for a Date and for a time with a zone', () => {
  assert.equal(toDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(toDate('2026-01-05T00:00:00Z').getTime(), Date.UTC(2026, 0, 5));
  assert.equal(toDate('2026/01/05 09:00+09:00').getTime(), Date.UTC(2026, 0, 5));
});

test('refuses days that do not exist instead of moving them', () => {
  for (const text of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-01-00', '2026-04-31', '2026-01-05 25:00', '2026-01-05 10:60']) {
    assert.equal(toDay(text), '', text);
    assert.equal(toDay(text, true), '', `${text} (declared)`);
  }
  assert.equal(toDay('2028-02-29'), '2028-02-29');
  assert.equal(toDate(new Date('x')), null);
});

test('other forms count only when the application says the column holds dates', () => {
  for (const value of ['Jan 5, 2026', new Date(2026, 0, 5).getTime()]) {
    assert.equal(toDay(value), '');
    assert.equal(toDay(value, true), '2026-01-05');
  }
  for (const value of [null, undefined, true, {}, 'hello', '2026-1-5-3']) assert.equal(toDay(value, true), '');
});

test('dateText leaves out a time of midnight', () => {
  assert.equal(dateText(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(dateText(new Date(2026, 0, 5, 9, 3)), '2026-01-05 09:03:00');
  assert.equal(dateText(new Date('x')), '');
});
