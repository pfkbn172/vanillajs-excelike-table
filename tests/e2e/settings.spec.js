// E. 設定の保存 — 何を × どこに。README「Remember sort, filters, widths, pinned/hidden columns, font size and theme」。
import { test, expect, S } from './driver.js';
const DATA = `Array.from({length:30},(_,i)=>({id:i,n:i,c:'ABC'[i%3],d:'2026-0'+(i%3+1)+'-05'}))`;
const start = (page, extra = '') =>
  page.evaluate(
    async ([d, x]) => {
      const o = (0, eval)(`({${x}})`);
      window.t = new window.ExceLikeTable('#table', { tableId: 'e', data: (0, eval)(d), columns: ['id', 'n', 'c', 'd'], ...o });
      await new Promise((r) => setTimeout(r, 90));
    },
    [DATA, extra],
  );
const adapter =
  'storageAdapter: (window.store ??= JSON.parse(sessionStorage.getItem("ad") || "{}"), { async save(k, v) { window.store[k] = JSON.parse(JSON.stringify(v)); sessionStorage.setItem("ad", JSON.stringify(window.store)); return true; }, async load(k) { return window.store[k] ?? null; }, async remove(k) { delete window.store[k]; sessionStorage.setItem("ad", JSON.stringify(window.store)); return true; }, isAvailable: () => true })';
const see = (page) =>
  page.evaluate(() => {
    const r = document.querySelector('#table');
    const q = (s) => [...r.querySelectorAll(s)];
    return {
      見出し: q('.excelike-title').map((x) => x.textContent),
      行: q('tbody tr').map((tr) => tr.querySelector('td[data-column="n"]')?.textContent ?? tr.textContent),
      幅: q('th').map((x) => x.offsetWidth),
      固定: q('th.is-pinned .excelike-title').map((x) => x.textContent),
      印: q('.excelike-filter.is-active').map((x) => x.dataset.column),
      文字: getComputedStyle(q('td')[0]).fontSize,
      余白: getComputedStyle(q('td')[0]).padding,
      色: getComputedStyle(q('th')[0]).backgroundColor,
      言語: q('.excelike-page')[0]?.textContent,
      並び: q('th[aria-sort]').map((x) => x.className + x.parentElement.dataset.column),
      書式: q('td').filter((x) => x.style.backgroundColor).length,
    };
  });
const columnSettings = async (page, f) => {
  await page.click(S.menu);
  await page.click('[data-action=columns]');
  await f();
  await page.click('[data-dialog=columns] .is-primary');
};
const OPS = {
  並べ替え: (p, t) => t.sort('n', 2),
  '値の絞り込み（文字）': async (p, t) => {
    await t.open('c');
    await t.toggle(0, false);
    await t.ok();
  },
  '値の絞り込み（数）': async (p, t) => {
    await t.open('n');
    await t.mode('values');
    await t.toggle(0, false);
    await t.ok();
  },
  数の範囲: async (p, t) => {
    await t.open('n');
    await t.mode('range');
    await p.fill(S.max, '4');
    await t.ok();
  },
  日付の範囲: async (p, t) => {
    await t.open('d');
    await t.mode('range');
    await p.fill(S.from, '2026-02-01');
    await t.ok();
  },
  日付の値: async (p, t) => {
    await t.open('d');
    await p.click('.excelike-btn[data-expand=month]');
    await p.locator('[data-level=month] input').first().uncheck();
    await t.settle();
    await t.ok();
  },
  列を隠す: (p) => columnSettings(p, () => p.uncheck('[data-show=c]')),
  列を固定: (p) => columnSettings(p, () => p.check('[data-pin=c]')),
  固定を外す: async (p, t) => {
    await columnSettings(p, () => p.check('[data-pin=c]'));
    await t.settle(1200);
    await columnSettings(p, () => p.uncheck('[data-pin=c]'));
  },
  列の幅: async (p) => {
    const b = await p.locator('.excelike-resize[data-resize=n]').boundingBox();
    await p.mouse.move(b.x + b.width / 2, b.y + 5);
    await p.mouse.down();
    await p.mouse.move(b.x + 60, b.y + 5, { steps: 3 });
    await p.mouse.up();
  },
  文字の大きさ: (p, t) => t.menu('fontSize', 'large'),
  行の高さ: (p, t) => t.menu('cellPadding', 'wide'),
  言語: (p, t) => t.menu('language', 'ja'),
  テーマ: (p, t) => t.menu('theme', 'ocean'),
  '1ページの件数': (p) => p.selectOption(S.size, '20'),
  'API setFilters': (p, t) => t.call((x) => x.setFilters({ c: ['B'] })),
  条件付き書式: (p, t) =>
    t.call((x) => {
      x.setRules([
        ...x.getRules(),
        { name: 'r', condition: { column: 'c', operator: 'equals', value: 'A' }, format: { backgroundColor: '#ff0000' } },
      ]);
    }),
  すべての絞り込みを解除: async (p, t) => {
    await t.open('c');
    await t.toggle(0, false);
    await t.ok();
    await t.settle(1200);
    await t.menu('clearFilters');
  },
  この列の絞り込みを解除: async (p, t) => {
    await t.open('c');
    await t.toggle(0, false);
    await t.ok();
    await t.settle(1200);
    await t.open('c');
    await t.clear();
  },
  並べ替えを解除: async (p, t) => {
    await t.sort('n');
    await t.settle(1200);
    await t.sort('n', 2);
  },
};
for (const [name, op] of Object.entries(OPS))
  test.describe(`E ${name}`, () => {
    test('E01 ブラウザに保存 → 再読込で同じ見た目', async ({ open }) => {
      const { page, table: t } = await open();
      await start(page);
      await op(page, t);
      await t.settle(1300);
      const a = await see(page);
      await page.reload();
      await start(page);
      await t.settle(150);
      expect(await see(page)).toEqual(a);
    });
    test('E02 操作の直後に再読込しても残る', async ({ open }) => {
      const { page, table: t } = await open();
      await start(page);
      await op(page, t);
      await t.settle(120);
      const a = await see(page);
      await page.reload();
      await start(page);
      await t.settle(150);
      expect(await see(page)).toEqual(a);
    });
    test('E03 storageAdapter だけに保存され、そこから戻る', async ({ open }) => {
      const { page, table: t } = await open();
      await start(page, adapter);
      await op(page, t);
      await t.settle(1300);
      const a = await see(page);
      expect.soft(await page.evaluate(() => Object.keys(localStorage)), 'ブラウザの保存は空').toEqual([]);
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.evaluate(() => localStorage.clear());
      await start(page, adapter);
      await t.settle(150);
      expect.soft(await see(page), '戻る').toEqual(a);
    });
    test('E04 persistSettings: false → 何も書かず、初期の見た目', async ({ open }) => {
      const { page, table: t } = await open();
      await start(page, 'persistSettings:false');
      const first = await see(page);
      await op(page, t);
      await t.settle(1300);
      expect.soft(await page.evaluate(() => Object.keys(localStorage)), '保存').toEqual([]);
      await page.reload();
      await start(page, 'persistSettings:false');
      await t.settle(150);
      expect.soft(await see(page), '再読込後').toEqual(first);
    });
  });
test.describe('E 保存まわりの異常', () => {
  const stored = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => /excelike/.test(k)));
  for (const [name, v] of [
    ['壊れたJSON', '{'],
    ['null', 'null'],
    ['数字', '1'],
    ['空の物', '{}'],
    ['配列', '[]'],
    ['知らない版', '{"version":"9.9.9","timestamp":1,"sortState":{"column":"n","direction":"asc"}}'],
    [
      '型ちがい',
      '{"version":"1.1.0","timestamp":1,"columnState":{"widths":{"n":"abc","id":-5,"c":null},"pinned":"c"},"filterState":{"filters":{"c":"A","zzz":["1"]},"rangeFilters":{"n":5},"filterModes":{"n":"range"}},"sortState":{"column":"zzz","direction":"up"}}',
    ],
    ['危ないキー', '{"version":"1.1.0","timestamp":1,"__proto__":{"x":1},"columnState":{"widths":{"__proto__":{"y":1}}}}'],
  ])
    test(`E10 保存の中身が「${name}」でも、全行が出てエラーなし`, async ({ open }) => {
      const { page, table: t, errors } = await open();
      await start(page);
      await t.sort('n');
      await t.call((x) => x.setFontSize('large'));
      await t.settle(1300);
      await page.evaluate((x) => Object.keys(localStorage).forEach((k) => localStorage.setItem(k, x)), v);
      await page.evaluate(() => {
        window.onbeforeunload = null;
      });
      const keep = await page.evaluate(() => ({ ...localStorage }));
      await page.reload();
      await page.evaluate((k) => {
        localStorage.clear();
        Object.entries(k).forEach(([a, b]) => localStorage.setItem(a, b));
      }, keep);
      await page.evaluate((x) => Object.keys(localStorage).forEach((k) => localStorage.setItem(k, x)), v);
      await start(page);
      await t.settle(200);
      expect.soft(await t.rows()).toBe(10);
      expect.soft(errors.filter((e) => !/console\.warning/.test(e))).toEqual([]);
    });
  test('E11 保存がいっぱいでも動く', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await page.evaluate(() => {
      let s = 'x'.repeat(1 << 20);
      while (s.length) {
        try {
          localStorage.setItem(`mine${localStorage.length}`, s);
        } catch {
          s = s.slice(0, s.length >> 1);
        }
      }
    });
    const mine = await page.evaluate(() => Object.keys(localStorage).length);
    await start(page);
    await t.sort('n', 2);
    await t.settle(1300);
    expect.soft(await t.rows()).toBe(10);
    expect
      .soft(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mine')).length), '利用者のデータは消えない')
      .toBe(mine);
    expect.soft(errors.filter((e) => !/console\./.test(e))).toEqual([]);
  });
  test('E12 保存がいっぱいの時、ほかの表の設定を消さない', async ({ open }) => {
    const { page, table: t } = await open();
    await page.evaluate(() => {
      for (const k of ['a', 'b', 'c', 'd']) localStorage.setItem(`excelike-table-${k}-state`, `{"timestamp":1,"sortState":{}}`);
      let s = 'x'.repeat(1 << 20);
      while (s.length) {
        try {
          localStorage.setItem(`mine${localStorage.length}`, s);
        } catch {
          s = s.slice(0, s.length >> 1);
        }
      }
    });
    await start(page);
    await t.sort('n', 2);
    await t.settle(700);
    expect(await page.evaluate(() => ['a', 'b', 'c', 'd'].filter((k) => localStorage.getItem(`excelike-table-${k}-state`)))).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
  });
  test('E13 「この表だけ消す」で、導入先のデータや別の表を消さない', async ({ open }) => {
    const { page, table: t } = await open();
    await start(page);
    await t.sort('n');
    await t.settle(1300);
    const mine = { user: '1', theme: 'dark', note_e: 'x', cart: '[]', 'excelike-table-e2-state': '{}', excelike_table_other: '{}' };
    await page.evaluate((m) => Object.entries(m).forEach(([k, v]) => localStorage.setItem(k, v)), mine);
    await t.menu('reset');
    await page.click('[data-dialog=reset] .is-primary');
    await t.settle(150);
    const left = await page.evaluate(() => Object.keys(localStorage));
    expect(
      Object.keys(mine).filter((k) => !left.includes(k)),
      '消えてしまったもの',
    ).toEqual([]);
  });
  test('E14 「消す」を押しても、導入先のページが勝手に再読込されない', async ({ open }) => {
    const { page, table: t } = await open();
    await start(page);
    await page.evaluate(() => {
      window.typing = '入力の途中';
    });
    await t.menu('reset');
    await page.click('[data-dialog=reset] .is-primary');
    await t.settle(900);
    expect(await page.evaluate(() => window.typing).catch(() => undefined)).toBe('入力の途中');
  });
  test('E15 「消す」で、見た目が初期に戻る', async ({ open }) => {
    const { page, table: t } = await open();
    await start(page);
    const a = await see(page);
    await t.sort('n', 2);
    await t.call((x) => x.setFontSize('large'));
    await t.settle(1300);
    await t.menu('reset');
    await page.click('[data-dialog=reset] .is-primary');
    await t.settle(900);
    await page.waitForLoadState();
    if (!(await page.evaluate(() => Boolean(window.t)))) await start(page);
    await t.settle(200);
    expect(await see(page)).toEqual(a);
  });
  test('E16 破棄したあとに保存が走らない', async ({ open }) => {
    const { page, table: t } = await open();
    await start(page);
    await t.sort('n');
    await t.call((x) => x.destroy());
    await page.evaluate(() => localStorage.clear());
    await t.settle(1300);
    expect(await stored(page)).toEqual([]);
  });
  test('E17 id の無い2つの表の設定が混ざらない', async ({ open }) => {
    const { page } = await open({ body: '<div class="x"></div><div class="x"></div>' });
    const go = () =>
      page.evaluate(async () => {
        const m = (i) => new window.ExceLikeTable(document.querySelectorAll('body>div')[i], { data: [3, 1, 2].map((n) => ({ n })) });
        const [a, b] = [m(0), m(1)];
        window.a = a;
        window.b = b;
        await new Promise((r) => setTimeout(r, 90));
      });
    await go();
    await page.evaluate(() => window.a.sort('n', 'asc'));
    await page.waitForTimeout(1300);
    await page.reload();
    await go();
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll('body>div')].map((d) => [...d.querySelectorAll('td')].map((x) => x.textContent).join('')),
      ),
    ).toEqual(['123', '312']);
  });
  test('E18 列が変わっても（消えた列の設定が残っていても）動く', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await start(page);
    await t.open('c');
    await t.toggle(0, false);
    await t.ok();
    await t.sort('c');
    await t.settle(1300);
    await page.reload();
    await start(page, "columns:['id','n']");
    expect.soft(await t.rows()).toBe(10);
    expect.soft(errors).toEqual([]);
  });
  test('E19 saveSettings / loadSettings / clearSettings が型定義どおり', async ({ open }) => {
    const { page, table: t } = await open();
    await start(page, 'persistSettings:false');
    await t.sort('n', 2);
    const r = await t.call(async (x) => {
      const s = await x.saveSettings();
      x.sort('n', 'asc');
      const l = await x.loadSettings();
      return [s, l];
    });
    expect.soft(r).toEqual([true, true]);
    expect.soft((await t.ids())[0], '戻した並び').toBe(29);
    await t.call((x) => x.clearSettings());
    await t.settle(50);
    expect.soft(await stored(page), '消したあと').toEqual([]);
  });
  test('E20 初めて開いただけでは何も書かない', async ({ open }) => {
    const { page, table: t } = await open();
    await start(page);
    await t.settle(1300);
    expect(await stored(page)).toEqual([]);
  });
  test('E21 adapter が失敗しても動く', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await start(
      page,
      'storageAdapter:{async save(){throw new Error("x")},async load(){throw new Error("x")},async remove(){throw new Error("x")},isAvailable:()=>true}',
    );
    await t.sort('n', 2);
    await t.settle(1300);
    expect.soft(await t.rows()).toBe(10);
    expect.soft(errors.filter((e) => !/console\./.test(e))).toEqual([]);
  });
});
