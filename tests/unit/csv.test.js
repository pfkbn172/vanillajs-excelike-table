import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toCSV } from '../../src/core/csv.js';

test('rows end with CRLF, special characters are quoted', () => {
  assert.equal(toCSV([['a', 'b'], ['x,y', '"q"'], ['1\n2', null]]), 'a,b\r\n"x,y","""q"""\r\n"1\n2",');
});

test('text that a spreadsheet would run as a formula is made harmless', () => {
  for (const text of ['=1+1', '+cmd', '-cmd', '@SUM(A1)', '\t=1', '  =1', '＝1', '－x']) assert.ok(toCSV([[text]]).replace(/^"/, '').startsWith("'"), JSON.stringify(text));
});

test('numbers and ordinary text are left alone', () => {
  assert.equal(toCSV([[-5, '-5', 'a=b', 'a-b', '007', 0, false]]), '-5,-5,a=b,a-b,007,0,false');
});
