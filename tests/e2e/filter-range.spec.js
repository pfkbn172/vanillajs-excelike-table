// B. 数の範囲 — 境界値分析。両端を含む。空の行は、選んだ時だけ出る（Excel と同じ）。期待値は「下限 <= 値 <= 上限」だけ。
import { test, expect, S, seq } from './driver.js';
const vals = [0, 1, 5, 10, 11, -3, null, 7];
const inRange = (lo, hi, blank = false, v = vals) =>
  v.flatMap((x, i) => ((x === null || x === undefined || x === '' ? blank : x >= lo && x <= hi) ? [i] : []));
const apply = async (t, page, lo, hi, blank) => {
  await t.open();
  await t.mode('range');
  if (hi !== null) await page.fill(S.max, String(hi));
  if (lo !== null) await page.fill(S.min, String(lo));
  if (blank !== undefined) await page.setChecked(S.blanks, blank);
  await t.ok();
};
test.describe('B 数の範囲', () => {
  for (const [name, lo, hi] of [
    ['最小ちょうど〜最大ちょうど', -3, 11],
    ['下限=最小+1', -2, 11],
    ['上限=最大-1', -3, 10],
    ['下限=上限（値あり）', 5, 5],
    ['下限=上限（値なし）', 6, 6],
    ['0〜0', 0, 0],
    ['負だけ', -3, -1],
    ['データより広い下限', -100, 11],
    ['データより広い上限', -3, 9999],
    ['小数の境目', 0.5, 10.5],
  ]) {
    test(`B01 ${name}`, async ({ open }) => {
      const { page, table: t } = await open();
      await t.values(vals);
      await apply(t, page, lo, hi);
      expect.soft(await t.ids()).toEqual(inRange(lo, hi));
      expect.soft(await t.marks(), '印').toEqual(['v']);
      await t.open();
      await t.mode('range');
      expect.soft([await page.inputValue(S.min), await page.inputValue(S.max)].map(Number), '開き直した時の値').toEqual([lo, hi]);
      await t.cancel();
      await t.settle(400);
      await page.reload();
      await t.values(vals);
      expect.soft(await t.ids(), '再読込後').toEqual(inRange(lo, hi));
    });
  }
  test('B02 空も含める → 再読込後も', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(vals);
    await apply(t, page, 0, 7, true);
    expect.soft(await t.ids()).toEqual(inRange(0, 7, true));
    await t.settle(400);
    await page.reload();
    await t.values(vals);
    expect.soft(await t.ids(), '再読込後').toEqual(inRange(0, 7, true));
  });
  test('B03 範囲を入れずにOK → 絞り込まない', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(vals);
    await apply(t, page, null, null, true);
    expect.soft(await t.ids()).toEqual(seq(8));
    expect.soft(await t.marks()).toEqual([]);
  });
  test('B04 触らずOK → 絞り込まれない・後から来た範囲外の値も出る', async ({ open }) => {
    const { table: t } = await open();
    await t.values(vals);
    await t.open();
    await t.ok();
    expect.soft(await t.ids()).toEqual(seq(8));
    expect.soft(await t.marks()).toEqual([]);
    await t.call((x) => x.setData([...x.getData(), { id: 99, v: 5000 }]));
    expect.soft(await t.ids()).toContain(99);
  });
  test('B05 範囲を打って取消', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(vals);
    await t.open();
    await t.mode('range');
    await page.fill(S.max, '1');
    await t.cancel();
    expect.soft(await t.ids()).toEqual(seq(8));
    expect.soft(await t.marks()).toEqual([]);
  });
  test('B06 範囲を打ってEsc', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(vals);
    await t.open();
    await t.mode('range');
    await page.fill(S.max, '1');
    await page.keyboard.press('Escape');
    await t.settle();
    expect.soft(await t.ids()).toEqual(seq(8));
    expect.soft(await t.marks()).toEqual([]);
  });
  test('B07 上限を消してOK → 上限なし', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(vals);
    await t.open();
    await t.mode('range');
    await page.fill(S.min, '7');
    await page.fill(S.max, '');
    await t.ok();
    expect(await t.ids()).toEqual(inRange(7, Infinity));
  });
  test('B08 下限を消してOK → 下限なし', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(vals);
    await t.open();
    await t.mode('range');
    await page.fill(S.max, '1');
    await page.fill(S.min, '');
    await t.ok();
    expect(await t.ids()).toEqual(inRange(-Infinity, 1));
  });
  test('B09 1文字ずつ打って上限を 10 にできる（途中の 1 で下限が変わらない）', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(vals);
    await t.open();
    await t.mode('range');
    await page.fill(S.min, '5');
    await page.locator(S.max).fill('');
    await page.locator(S.max).pressSequentially('10');
    expect.soft(await page.inputValue(S.max)).toBe('10');
    await t.ok();
    expect.soft(await t.ids()).toEqual(inRange(5, 10));
  });
  test('B10 1文字ずつ打って下限を負にできる', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(vals);
    await t.open();
    await t.mode('range');
    await page.locator(S.min).fill('');
    await page.locator(S.min).pressSequentially('-1');
    await t.ok();
    expect(await t.ids()).toEqual(inRange(-1, 11));
  });
  for (const [name, v] of [
    ['小数', [0.1, 0.25, 0.3, 1.005]],
    ['極小', [1e-7, 2e-7, 5e-7]],
    ['極大', [1e21, 2e21, 5]],
    ['安全な整数の上限', [Number.MAX_SAFE_INTEGER, 1, 2]],
    ['全部同じ値', [5, 5, 5]],
    ['1行だけ', [42]],
    ['数字の文字列', ['10', '9', '100']],
    ['小数の文字列', ['1.5', '2.25', '10']],
    ['全部空', [null, '', undefined]],
    ['0だけ', [0, 0]],
  ]) {
    test(`B11 ${name}: 上限だけ打ち直して同じ値でOK → 全部残る`, async ({ open }) => {
      const { page, table: t, errors } = await open();
      await t.values(v);
      await t.open();
      await t.mode('range');
      if (await page.locator(`${S.max}:visible`).count()) {
        const now = await page.inputValue(S.max);
        await page.fill(S.max, now);
        await page.locator(S.max).dispatchEvent('input');
      }
      await t.ok();
      expect.soft(await t.ids()).toEqual(seq(v.length));
      expect.soft(errors).toEqual([]);
    });
  }
  test('B12 つまみを左端から右端へ動かす・値と行が一致', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(seq(101));
    await t.open();
    await t.mode('range');
    const s = await page.locator('.excelike-slider').boundingBox();
    await page.mouse.move(s.x + 9, s.y + s.height / 2);
    await page.mouse.down();
    await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2, { steps: 4 });
    await page.mouse.up();
    const lo = Number(await page.inputValue(S.min));
    expect.soft(Math.abs(lo - 50), `下限 ${lo}`).toBeLessThan(3);
    await t.ok();
    expect.soft(await t.ids()).toEqual(seq(101).filter((x) => x >= lo));
  });
  test('B13 つまみをキーボードで動かせる', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(seq(11));
    await t.open();
    await t.mode('range');
    await page.locator('[data-slider=min]').focus();
    await page.keyboard.press('ArrowRight');
    expect(await page.inputValue(S.min)).toBe('1');
  });
  test('B14 範囲 → 値 → 範囲と切り替えて取消 → 元の絞り込みのまま', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(vals);
    await apply(t, page, 1, 7);
    const w = inRange(1, 7);
    await t.open();
    await t.mode('values');
    await t.mode('range');
    await t.mode('values');
    await t.cancel();
    expect.soft(await t.ids()).toEqual(w);
    expect.soft(await t.marks()).toEqual(['v']);
  });
  test('B15 範囲で絞ってから「値を選択」でOK → 範囲は解除される', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(vals);
    await apply(t, page, 1, 7);
    await t.open();
    await t.mode('values');
    await t.all(true);
    await t.ok();
    expect.soft(await t.ids()).toEqual(seq(8));
    expect.soft(await t.marks()).toEqual([]);
  });
  test('B16 上限 < 下限 → OK は押せず、理由が出る', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(vals);
    await t.open();
    await t.mode('range');
    await page.fill(S.min, '7');
    await page.fill(S.max, '1');
    expect.soft(await page.locator(S.ok).isDisabled()).toBe(true);
    expect.soft(await page.innerText('.excelike-popup-body .excelike-error')).not.toBe('');
  });
  test('B17 filterType: "range" を指定した列は文字が混ざっても範囲で絞れる', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(['N/A', 1, 2, 3], { col: { filterType: 'range' } });
    await t.open();
    await expect(page.locator(S.tab).first()).toBeVisible();
  });
  test('B18 filterType: "text" を指定した数の列は値の一覧になる', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values([1, 2, 3], { col: { filterType: 'text' } });
    await t.open();
    expect(await page.locator(S.min).count()).toBe(0);
  });
});
