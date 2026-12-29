// D. 並べ替えとページ送り — 件数と1ページの件数の境界。
import { test, expect, S, seq } from './driver.js';
const mount = (t, n, pagination, more = {}) =>
  t.mount(
    ([k, p, m]) => ({ data: Array.from({ length: k }, (_, i) => ({ id: i, g: i % 3 })), columns: ['id', 'g'], pagination: p, ...m }),
    [n, pagination, more],
  );
test.describe('D ページ', () => {
  for (const n of [0, 1, 9, 10, 11, 20, 21, 100, 101])
    for (const size of [1, 10, 25, 100])
      test(`D01 ${n}件・${size}件ずつ: 最初から最後のページまで全行が1回ずつ出る`, async ({ open }) => {
        const { page, table: t } = await open();
        await mount(t, n, { pageSize: size });
        const pages = Math.max(1, Math.ceil(n / size));
        const seen = [];
        const step = Math.min(pages, 12);
        for (let p = 1; p <= step; p++) {
          const ids = await t.ids();
          expect.soft(ids.length, `${p}ページ目の行数`).toBe(Math.min(size, Math.max(0, n - (p - 1) * size)));
          seen.push(...ids);
          const nums = (await t.text(S.info)).match(/\d+/g).map(Number);
          expect.soft(nums, `${p}ページ目の案内`).toEqual(n ? [(p - 1) * size + 1, Math.min(p * size, n), n] : [0, 0, 0]);
          expect.soft((await t.text(S.page)).match(/\d+/g).map(Number), 'ページ番号').toEqual([p, pages]);
          const b = page.locator('[data-page]');
          expect.soft([await b.first().isDisabled(), await b.last().isDisabled()], '前・次が押せるか').toEqual([p === 1, p === pages]);
          if (p < pages) {
            await page.click('[data-page=next]');
            await t.settle(5);
          }
        }
        expect.soft(seen).toEqual(seq(Math.min(n, step * size)));
        expect.soft(await page.inputValue(S.size), '件数の選択欄').toBe(String(size));
      });
  for (const [name, p] of [
    ['0', { pageSize: 0 }],
    ['負', { pageSize: -5 }],
    ['文字の "10"', { pageSize: '10' }],
    ['小数 2.5', { pageSize: 2.5 }],
    ['null', { pageSize: null }],
  ])
    test(`D02 1ページの件数が ${name} でも表が壊れない`, async ({ open }) => {
      const { table: t } = await open();
      await mount(t, 30, p);
      const r = await t.rows();
      expect.soft(r).toBeGreaterThan(0);
      expect.soft(await t.text(S.pager)).not.toMatch(/NaN|Infinity|undefined|(^|\s)-\d/);
      expect.soft(Number.isInteger(r)).toBe(true);
    });
  for (const [name, c, want] of [
    ['最初のページ', 1, 1],
    ['2ページ目', 2, 2],
    ['最後', 3, 3],
    ['行き過ぎ', 99, 3],
    ['0', 0, 1],
    ['負', -1, 1],
  ])
    test(`D03 current が ${name}`, async ({ open }) => {
      const { table: t } = await open();
      await mount(t, 30, { pageSize: 10, current: c });
      expect((await t.text(S.page)).match(/\d+/g).map(Number)).toEqual([want, 3]);
      expect(await t.rows()).toBe(10);
    });
  test('D04 件数を変えると選んだ件数になり、再読込後も', async ({ open }) => {
    const { page, table: t } = await open();
    await mount(t, 100, {});
    await page.selectOption(S.size, '50');
    await t.settle(1200);
    expect.soft(await t.rows()).toBe(50);
    await page.reload();
    await mount(t, 100, {});
    expect.soft(await t.rows(), '再読込後').toBe(50);
  });
  test('D05 後ろのページで setFilters → 1ページ目から', async ({ open }) => {
    const { table: t } = await open();
    await mount(t, 100, {});
    await t.call((x) => {
      x.setState({ page: 9 });
      x.setFilters({ g: [1] });
    });
    expect.soft(await t.rows()).toBe(10);
  });
  test('D06 後ろのページで範囲の絞り込み → 1ページ目から', async ({ open }) => {
    const { page, table: t } = await open();
    await mount(t, 100, {});
    await t.call((x) => x.setState({ page: 9 }));
    await t.open('id');
    await t.mode('range');
    await page.fill(S.max, '4');
    await t.ok();
    expect(await t.ids()).toEqual([0, 1, 2, 3, 4]);
  });
  test('D07 後ろのページで値の絞り込み → 1ページ目から', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({ data: Array.from({ length: 100 }, (_, i) => ({ id: i, g: 'abc'[i % 3] })) }));
    await t.call((x) => x.setState({ page: 9 }));
    await t.open('g');
    await t.toggle(0, false);
    await t.ok();
    expect(await t.rows()).toBe(10);
  });
  test('D08 絞ったあと解除 → ページが範囲内', async ({ open }) => {
    const { table: t } = await open();
    await mount(t, 100, {});
    await t.call((x) => {
      x.setFilters({ g: [1] });
      x.setState({ page: 3 });
      x.clearAllFilters();
    });
    expect(await t.rows()).toBe(10);
  });
  test('D09 データが減ったら、いまのページが範囲内に戻る', async ({ open }) => {
    const { table: t } = await open();
    await mount(t, 100, {});
    await t.call((x) => {
      x.setState({ page: 9 });
      x.setData([{ id: 1, g: 0 }]);
    });
    expect(await t.ids()).toEqual([1]);
  });
  test('D10 並べ替えは全ページを通して効く', async ({ open }) => {
    const { table: t } = await open();
    await mount(t, 25, {});
    await t.sort('id', 2);
    expect(await t.ids()).toEqual(seq(10, (i) => 24 - i));
  });
  test('D11 handlePageChange に範囲外を渡しても空にならない', async ({ open }) => {
    const { table: t } = await open();
    await mount(t, 25, {});
    for (const p of [0, -1, 99, NaN, '2']) {
      await t.call((x, y) => x.setState({ page: y }), p);
      expect.soft(await t.rows(), `渡した値 ${p}`).toBeGreaterThan(0);
    }
  });
  test('D12 showTotal に渡る値と、返した文字が文字として出る', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(() => ({
      data: Array.from({ length: 25 }, (_, i) => ({ id: i })),
      pagination: {
        showTotal: (n, r) => {
          window.got = [n, r];
          return '<img src=x onerror="window.pwned=1">合計';
        },
      },
    }));
    await t.settle(100);
    expect.soft(await page.evaluate(() => window.got)).toEqual([25, [1, 10]]);
    expect.soft(await page.evaluate(() => window.pwned), 'HTMLとして動かない').toBeUndefined();
  });
  test('D13 データが0件のとき、そう書いてある', async ({ open }) => {
    const { table: t } = await open();
    await mount(t, 0, {}, { locale: 'ja' });
    expect(await t.text('')).toMatch(/データ|ありません/);
  });
  test('D14 絞り込んで0件のとき、そう書いてある', async ({ open }) => {
    const { table: t } = await open();
    await mount(t, 5, {}, { locale: 'ja' });
    await t.call((x) => x.setFilters({ g: ['無い値'] }));
    expect.soft(await t.rows()).toBeLessThanOrEqual(1);
    expect.soft(await t.text('')).toMatch(/データ|ありません/);
  });
  test('D15 pagination: false は全行・ページ送りの部品なし', async ({ open }) => {
    const { page, table: t } = await open();
    await mount(t, 60, false);
    expect.soft(await t.rows()).toBe(60);
    expect.soft(await page.locator('[data-page]').count()).toBe(0);
  });
});
test.describe('D 並べ替え', () => {
  const go = async (open, data, col = {}) => {
    const x = await open();
    await x.table.values(data, { col });
    return x.table;
  };
  test('D20 同じ値は元の順（安定）・昇順も降順も', async ({ open }) => {
    const t = await go(open, ['b', 'a', 'b', 'a', 'b']);
    await t.sort('v');
    expect.soft(await t.ids()).toEqual([1, 3, 0, 2, 4]);
    await t.sort('v');
    expect.soft(await t.ids()).toEqual([0, 2, 4, 1, 3]);
  });
  test('D21 大文字と小文字を区別しない（Excel と同じ）', async ({ open }) => {
    const t = await go(open, ['b', 'A', 'a', 'C']);
    await t.sort('v');
    expect(await t.ids()).toEqual([1, 2, 0, 3]);
  });
  test('D22 かなの順（日本語）', async ({ open }) => {
    const t = await go(open, ['うめ', 'アキ', 'いぬ', 'エビ']);
    await t.sort('v');
    expect(await t.ids()).toEqual([1, 2, 0, 3]);
  });
  test('D23 数と文字が混ざると 数 → 文字 → 空', async ({ open }) => {
    const t = await go(open, ['b', 10, null, 9, 'a']);
    await t.sort('v');
    expect(await t.ids()).toEqual([3, 1, 4, 0, 2]);
  });
  test('D24 NaN・Infinity が混ざっても残りの順は正しい', async ({ open }) => {
    const t = await go(open, [3, NaN, 1, Infinity, 2]);
    await t.sort('v');
    expect((await t.ids()).filter((i) => i !== 1)).toEqual([2, 4, 0, 3]);
  });
  test('D25 sorter を渡すとそのとおり・逆順はその逆', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({
      pagination: false,
      data: ['大', '小', '中'].map((v, id) => ({ id, v })),
      columns: ['id', { key: 'v', sorter: (a, b) => '小中大'.indexOf(a.v) - '小中大'.indexOf(b.v) }],
    }));
    await t.sort('v');
    expect.soft(await t.ids()).toEqual([1, 2, 0]);
    await t.sort('v');
    expect.soft(await t.ids()).toEqual([0, 2, 1]);
  });
  test('D26 並べ替え中に setData → 並べ替えが効いたまま', async ({ open }) => {
    const t = await go(open, [3, 1, 2]);
    await t.sort('v');
    await t.call((x) =>
      x.setData([
        { id: 0, v: 9 },
        { id: 1, v: 4 },
      ]),
    );
    expect(await t.ids()).toEqual([1, 0]);
  });
  test('D27 利用者の配列そのものは並べ替わらない', async ({ open }) => {
    const { page, table: t } = await open();
    await page.evaluate(async () => {
      window.src = [
        { id: 0, v: 3 },
        { id: 1, v: 1 },
      ];
      window.t = new window.ExceLikeTable('#table', { data: window.src });
      await new Promise((r) => setTimeout(r, 60));
    });
    await t.sort('v');
    expect(await page.evaluate(() => window.src.map((r) => r.id))).toEqual([0, 1]);
  });
  test('D28 真偽の列', async ({ open }) => {
    const t = await go(open, [true, false, null, true]);
    await t.sort('v');
    expect(await t.ids()).toEqual([1, 0, 3, 2]);
  });
  test('D29 Date型の列', async ({ open }) => {
    const t = await go(open, [new Date(3e12), new Date(1e12), null, new Date(2e12)]);
    await t.sort('v');
    expect(await t.ids()).toEqual([1, 3, 0, 2]);
  });
  test('D30 入れ子の値 dataIndex と key が違う列', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({ pagination: false, data: [3, 1, 2].map((n, id) => ({ id, num: n })), columns: ['id', { key: 'x', dataIndex: 'num' }] }));
    await t.sort('x');
    expect.soft(await t.ids()).toEqual([1, 2, 0]);
    await t.open('x');
    await t.mode('values');
    await t.toggle(0, false);
    await t.ok();
    expect.soft(await t.ids()).toEqual([2, 0]);
  });
});
