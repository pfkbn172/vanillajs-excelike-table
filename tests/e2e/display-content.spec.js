// R2. 画面に出ている文字の中身 — 位置や色は正しくても、書いてあることが違うもの。
import { test, expect, S } from './driver.js';
const D = () => ({
  columns: [{ key: 'id' }, { key: 'w' }, { key: 'n' }, { key: 'd' }, { key: 'h', render: (v) => `<b>${v}</b>` }],
  data: Array.from({ length: 24 }, (_, i) => ({
    id: i,
    w: ['東京', '大阪', null][i % 3],
    n: [5, 10.5, null, 7][i % 4],
    d: `2026-0${(i % 3) + 1}-0${(i % 2) + 1}`,
    h: `品${i % 4}`,
  })),
});
const count = (page, s) => page.$$eval(`${S.pop} ${s}`, (e) => e.filter((x) => x.offsetParent).map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
for (const lang of ['ja', 'en'])
  test.describe(`R2 中身 ${lang}`, () => {
    const go = async (open, col) => {
      const { page, table: t } = await open();
      await t.mount(D);
      await t.call((x, l) => x.setLanguage(l), lang);
      await t.open(col);
      return { page, t };
    };
    test(`R201 件数（文字） ${lang}`, async ({ open }) => {
      const { page } = await go(open, 'w');
      expect((await count(page, '.excelike-option-count')).sort()).toEqual(['(8)', '(8)', '(8)']);
    });
    test(`R202 件数（数の「値を選択」） ${lang}`, async ({ open }) => {
      const { page, t } = await go(open, 'n');
      await t.mode('values');
      expect((await count(page, '.excelike-option-count')).sort()).toEqual(['(6)', '(6)', '(6)', '(6)']);
    });
    test(`R203 件数（日付の年・月・日） ${lang}`, async ({ open }) => {
      const { page, t } = await go(open, 'd');
      await page.click('.excelike-btn[data-expand=day]');
      await t.settle(100);
      const c = (await page.locator(S.pop).innerText()).match(/\(\d+\)?/g).sort();
      expect(c).toEqual([...Array(1).fill('(24)'), ...Array(6).fill('(4)'), ...Array(3).fill('(8)')].sort());
    });
    test(`R205 render した列: 候補の文字が表と同じ ${lang}`, async ({ open }) => {
      const { t } = await go(open, 'h');
      expect((await t.options()).map((x) => x.label)).toEqual(['品0', '品1', '品2', '品3']);
    });
    test(`R206 日付の範囲の欄・数の説明が、いまの範囲と同じ ${lang}`, async ({ open }) => {
      const { page, t } = await go(open, 'd');
      await t.mode('range');
      expect.soft([await page.inputValue(S.from), await page.inputValue(S.to)]).toEqual(['', '']);
      expect.soft(await page.innerText('[data-role=data-range]')).toMatch(/2026\/01\/01.*2026\/03\/02/);
      await t.cancel();
      await t.open('n');
      await t.mode('range');
      await page.fill(S.max, '8');
      await t.settle(100);
      expect.soft(await page.inputValue('[data-slider=max]')).toBe('8');
    });
  });
