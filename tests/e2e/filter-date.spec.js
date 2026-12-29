// C. 日付の絞り込み — 書き方 × 時間帯 × 年月日の単位 × 境界。期待値は「画面に出ている暦の日付」から計算する。
import { test, expect, S, seq } from './driver.js';
const ZONES = ['Asia/Tokyo', 'UTC', 'America/Los_Angeles', 'Pacific/Kiritimati'];
const days = ['2025-12-31', '2026-01-01', '2026-01-31', '2026-02-01', '2024-02-29', '2026-02-28'];
const FORMS = {
  '年-月-日': (d) => d,
  '年/月/日': (d) => d.replaceAll('-', '/'),
  '時刻つき（地方時）': (d) => `${d}T09:30`,
  '時刻つき（空白区切り）': (d) => `${d} 23:59:59`,
  'Date型（地方時の0時）': (d) => ({ local: d }),
};
const put = (t, forms, opts = {}) =>
  t.page.evaluate(
    async ([vs, o]) => {
      const v = vs.map((x) => (x && x.local ? new Date(`${x.local}T00:00`) : x));
      window.t = new window.ExceLikeTable('#table', {
        pagination: false,
        columns: [
          { key: 'id', filterable: false },
          { key: 'v', ...o.col },
        ],
        data: v.map((x, i) => ({ id: i, v: x })),
        ...o.table,
      });
      await new Promise((r) => setTimeout(r, 60));
    },
    [forms, opts],
  );
const level = async (page, l) => {
  await page.click(`.excelike-btn[data-expand="${l}"]`);
  await page.waitForTimeout(30);
};
const years = (page) => page.$$eval('[data-level=year] .excelike-option-text', (e) => e.map((x) => x.firstChild.textContent.trim()));
const box = { year: '[data-level=year] input', month: '[data-level=month] input', day: '[data-level=day] input' };
for (const tz of ZONES) {
  test.describe(`C ${tz}`, () => {
    for (const [form, f] of Object.entries(FORMS)) {
      const vs = days.map(f);
      const all = seq(days.length);
      test(`C01 ${form}: 日付の列と分かり、年の一覧が合う`, async ({ open }) => {
        const { page, table: t } = await open({ timezoneId: tz });
        await put(t, vs);
        await t.open();
        expect(await years(page)).toEqual(['2024', '2025', '2026']);
      });
      test(`C02 ${form}: 年を1つ外す`, async ({ open }) => {
        const { page, table: t } = await open({ timezoneId: tz });
        await put(t, vs);
        await t.open();
        const y = await years(page);
        await page.locator(box.year).nth(y.indexOf('2026')).uncheck();
        await t.settle();
        await t.ok();
        expect.soft(await t.ids()).toEqual(all.filter((i) => !days[i].startsWith('2026')));
        expect.soft(await t.marks()).toEqual(['v']);
      });
      test(`C03 ${form}: 月を1つ外す`, async ({ open }) => {
        const { page, table: t } = await open({ timezoneId: tz });
        await put(t, vs);
        await t.open();
        await level(page, 'month');
        await page.locator(box.month).nth(2).uncheck();
        await t.settle();
        await t.ok();
        expect(await t.ids()).toEqual(all.filter((i) => !days[i].startsWith('2026-01')));
      });
      test(`C04 ${form}: 日を1つ外す`, async ({ open }) => {
        const { page, table: t } = await open({ timezoneId: tz });
        await put(t, vs);
        await t.open();
        await level(page, 'day');
        await page.locator(box.day).nth(2).uncheck();
        await t.settle();
        await t.ok();
        expect(await t.ids()).toEqual(all.filter((i) => days[i] !== '2026-01-01'));
      });
      for (const [n, a, b] of [
        ['1日だけ', '2026-01-01', '2026-01-01'],
        ['月末まで', '2026-01-01', '2026-01-31'],
        ['翌月1日から', '2026-02-01', '2026-02-28'],
        ['うるう日', '2024-02-29', '2024-02-29'],
      ]) {
        test(`C05 ${form}: 範囲 ${n}`, async ({ open }) => {
          const { page, table: t } = await open({ timezoneId: tz });
          await put(t, vs);
          await t.open();
          await t.mode('range');
          await page.fill(S.from, a);
          await page.fill(S.to, b);
          await t.ok();
          expect(await t.ids()).toEqual(all.filter((i) => days[i] >= a && days[i] <= b));
        });
      }
    }
  });
}
test.describe('C 日付の操作', () => {
  const vs = ['2026-01-05', '2026-01-06', '', '2026-02-01', '2025-02-01', null];
  const go = async (open, v = vs, o) => {
    const x = await open();
    await put(x.table, v, o);
    return x;
  };
  test('C10 何も変えずOK → 全部残る・印なし・新しい年の行も出る', async ({ open }) => {
    const { table: t } = await go(open);
    await t.open();
    await t.ok();
    expect.soft(await t.ids()).toEqual(seq(6));
    expect.soft(await t.marks()).toEqual([]);
    await t.call((x) => x.setData([...x.getData(), { id: 99, v: '2030-01-01' }]));
    expect.soft(await t.ids()).toContain(99);
  });
  for (const l of ['month', 'day'])
    test(`C11 ${l} を開いて何も変えずOK`, async ({ open }) => {
      const { page, table: t } = await go(open);
      await t.open();
      await level(page, l);
      await t.ok();
      expect.soft(await t.ids()).toEqual(seq(6));
      expect.soft(await t.marks()).toEqual([]);
    });
  test('C12 日を1つ外し、年の表示に戻してOK → 外したまま', async ({ open }) => {
    const { page, table: t } = await go(open);
    await t.open();
    await level(page, 'day');
    await page.locator(box.day).nth(1).uncheck();
    await level(page, 'year');
    await t.ok();
    expect(await t.ids()).toEqual([1, 2, 3, 4, 5]);
  });
  test('C13 空だけ外す', async ({ open }) => {
    const { page, table: t } = await go(open);
    await t.open();
    await page.locator('.excelike-list input').last().uncheck();
    await t.settle();
    await t.ok();
    expect(await t.ids()).toEqual([0, 1, 3, 4]);
  });
  test('C14 空だけ残す', async ({ open }) => {
    const { page, table: t } = await go(open);
    await t.open();
    await t.all(false);
    await page.locator('.excelike-list input').last().check();
    await t.settle();
    await t.ok();
    expect(await t.ids()).toEqual([2, 5]);
  });
  test('C15 日で絞って開き直すと、外した日・途中の月と年の印が合う', async ({ open }) => {
    const { page, table: t } = await go(open);
    await t.open();
    await level(page, 'day');
    await page.locator(box.day).nth(1).uncheck();
    await t.settle();
    await t.ok();
    await t.open();
    await level(page, 'day');
    expect.soft(await page.$$eval(box.day, (e) => e.map((x) => x.checked)), '日').toEqual([true, false, true, true]);
    expect.soft(await page.$$eval(box.month, (e) => e.map((x) => [x.checked, x.indeterminate])), '月').toEqual([
      [true, false],
      [false, true],
      [true, false],
    ]);
    expect.soft(await page.$$eval(box.year, (e) => e.map((x) => [x.checked, x.indeterminate])), '年').toEqual([
      [true, false],
      [false, true],
    ]);
  });
  test('C16 月で絞って言語を切り替える', async ({ open }) => {
    const { page, table: t } = await go(open);
    await t.open();
    await level(page, 'month');
    await page.locator(box.month).nth(1).uncheck();
    await t.settle();
    await t.ok();
    const a = await t.ids();
    await t.call((x) => {
      x.setLanguage('ja');
      x.setData(x.getData());
    });
    expect.soft(await t.ids()).toEqual(a);
    await t.settle(1200);
    await page.reload();
    await put(t, vs);
    expect.soft(await t.ids(), '再読込後').toEqual(a);
  });
  test('C17 日本語の表示で月の件数が合う', async ({ open }) => {
    const { page, table: t } = await go(open, vs, { table: { locale: 'ja' } });
    await t.open();
    await level(page, 'month');
    expect(await page.$$eval('[data-level=month] .excelike-option-count', (e) => e.map((x) => x.textContent))).toEqual(['(1)', '(2)', '(1)']);
  });
  test('C18 英語の表示で月の件数が合う（ブラウザは日本語）', async ({ open }) => {
    const { page, table: t } = await go(open);
    await t.open();
    await level(page, 'month');
    expect(await page.$$eval('[data-level=month] .excelike-option-count', (e) => e.map((x) => x.textContent))).toEqual(['(1)', '(2)', '(1)']);
  });
  test('C19 時刻つきの同じ日は1つにまとまる', async ({ open }) => {
    const { page, table: t } = await go(open, ['2026-01-05T09:00', '2026-01-05T18:00', '2026-01-06T09:00']);
    await t.open();
    await level(page, 'day');
    expect(await page.locator('[data-level=day]').count()).toBe(2);
  });
  for (const [n, v] of [
    ['ありえない日付', '2026-02-30'],
    ['日付でない文字', 'N/A'],
    ['未定という文字', '未定'],
  ])
    test(`C20 ${n}が混ざっても NaN や Invalid と出ない・何も変えずOKで残る`, async ({ open }) => {
      const { page, table: t, errors } = await go(open, ['2026-01-05', v, '2026-03-01']);
      await t.open();
      await level(page, 'day');
      const x = await page.locator(S.pop).innerText();
      expect.soft(x).not.toMatch(/NaN|Invalid|undefined/);
      await t.ok();
      expect.soft(await t.ids()).toEqual([0, 1, 2]);
      expect.soft(errors).toEqual([]);
    });
  test('C21 範囲の開始だけ・終了だけでも絞れる', async ({ open }) => {
    const { page, table: t } = await go(open);
    await t.open();
    await t.mode('range');
    await page.fill(S.from, '2026-01-06');
    await page.fill(S.to, '');
    await t.ok();
    expect.soft(await t.ids()).toEqual([1, 3]);
    expect.soft(await t.marks()).toEqual(['v']);
  });
  test('C22 範囲に空も含める → 再読込後も', async ({ open }) => {
    const { page, table: t } = await go(open);
    await t.open();
    await t.mode('range');
    await page.fill(S.from, '2026-01-06');
    await page.check(S.blanks);
    await t.ok();
    expect.soft(await t.ids()).toEqual([1, 2, 3, 5]);
    await t.settle(400);
    await page.reload();
    await put(t, vs);
    expect.soft(await t.ids(), '再読込後').toEqual([1, 2, 3, 5]);
  });
  test('C23 範囲で絞った印が、描き直しても残る', async ({ open }) => {
    const { page, table: t } = await go(open);
    await t.open();
    await t.mode('range');
    await page.fill(S.from, '2026-02-01');
    await t.ok();
    expect.soft(await t.marks()).toEqual(['v']);
    await t.call((x) => x.setData(x.getData()));
    expect.soft(await t.marks(), '描き直し後').toEqual(['v']);
  });
  test('C24 月の検索（2月 / Feb）', async ({ open }) => {
    const { page, table: t } = await go(open);
    await t.open();
    await page.locator(`${S.search}:visible`).fill('Feb');
    await t.settle();
    await t.ok();
    expect(await t.ids()).toEqual([3, 4]);
  });
  test('C25 日付の列が最初の10行空でも、日付の列と分かる', async ({ open }) => {
    const { page, table: t } = await go(open, [...seq(12, () => null), '2026-01-05']);
    await t.open();
    expect(await page.locator('[data-level=year]').count()).toBe(1);
  });
  test('C26 ColumnHelpers.date の表示が、どの時間帯でも元の日付と同じ', async ({ open }) => {
    for (const timezoneId of ZONES) {
      const { page, table: t } = await open({ timezoneId, locale: 'ja-JP' });
      await page.evaluate(async () => {
        window.t = new window.ExceLikeTable('#table', { data: [{ id: 0, v: '2026-01-01' }], columns: ['id', window.ColumnHelpers.date('v', 'V')] });
        await new Promise((r) => setTimeout(r, 60));
      });
      expect.soft(await t.col('v'), timezoneId).toEqual(['2026/1/1']);
    }
  });
  test('C27 並べ替えは日付の順（書き方が違っても）', async ({ open }) => {
    const { table: t } = await go(open, ['2026/2/1', '2026/10/1', '2025/12/1', '']);
    await t.sort('v');
    expect.soft(await t.ids()).toEqual([2, 0, 1, 3]);
    await t.sort('v');
    expect.soft(await t.ids()).toEqual([1, 0, 2, 3]);
  });
});
