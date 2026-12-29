// F. 公開メソッドとオプション — おかしな値・呼ぶ時期・二重の呼び出し。README と型定義に書いてあることが期待値。
import { test, expect, S } from './driver.js';
const base = (page, extra = '') =>
  page.evaluate(async (x) => {
    window.t = new window.ExceLikeTable('#table', {
      data: Array.from({ length: 12 }, (_, i) => ({ id: i, city: ['東京', '大阪', '名古屋'][i % 3], n: i })),
      ...(0, eval)(`({${x}})`),
    });
    await new Promise((r) => setTimeout(r, 80));
  }, extra);
const BAD = { undefined, null: null, 空文字: '', 文字: 'x', 数: 5, 真: true, 配列: [], 物: {} };
test.describe('F 公開API', () => {
  for (const m of ['setData', 'updateData', 'setFilters', 'setFontSize', 'setCellPadding', 'setLanguage', 'applyTheme', 'exportCSV'])
    for (const [name, v] of Object.entries(BAD))
      test(`F01 ${m}(${name}) で表が壊れない`, async ({ open }) => {
        const { page, table: t, errors } = await open();
        await base(page);
        const r = await page.evaluate(
          async ([k, x]) => {
            try {
              const o = k === 'exportCSV' ? (x && typeof x === 'object' && !Array.isArray(x) ? { ...x, download: false } : { download: false }) : x;
              await window.t[k](o);
              return 'ok';
            } catch (e) {
              return `${e.name}: ${e.message}`;
            }
          },
          [m, v],
        );
        await t.settle(60);
        expect.soft(r === 'ok' || /ExceLikeTable|must be|expects/.test(r), `例外は理由の分かる文だけ: ${r}`).toBe(true);
        expect.soft(await page.locator(`${t.root} thead th`).count(), '見出しが残る').toBeGreaterThan(m.includes('Data') ? -1 : 0);
        expect.soft(await page.locator(t.root).innerText()).not.toMatch(/undefined|NaN|\[object|filter\.|menu\./);
        expect.soft(errors.filter((e) => !e.startsWith('console.warning'))).toEqual([]);
        await t
          .call((x) => {
            x.setData([{ id: 1, city: 'a', n: 1 }]);
            x.clearAllFilters();
          })
          .catch(() => {});
        expect.soft(await t.rows(), 'そのあと正しく使える').toBe(1);
      });
  for (const m of [
    'setData',
    'setFilters',
    'clearAllFilters',
    'setFontSize',
    'setLanguage',
    'applyTheme',
    'exportCSV',
    'getData',
    'getFilters',
    'destroy',
    'showConditionalFormatting',
  ])
    test(`F02 作った直後（同じ行で） ${m}`, async ({ open }) => {
      const { page, errors } = await open();
      const r = await page.evaluate(async (k) => {
        const a =
          {
            setData: [[{ id: 9 }]],
            setFilters: [{ city: ['A'] }],
            setFontSize: ['large'],
            setLanguage: ['ja'],
            applyTheme: ['ocean'],
            exportCSV: [{ download: false }],
          }[k] ?? [];
        try {
          const t = new window.ExceLikeTable('#table', {
            data: [
              { id: 1, city: 'A' },
              { id: 2, city: 'B' },
            ],
          });
          const v = await t[k](...a);
          await new Promise((q) => setTimeout(q, 100));
          return { v, n: document.querySelectorAll('#table tbody tr').length, d: document.querySelector('#table').innerHTML.length };
        } catch (e) {
          return { e: e.message };
        }
      }, m);
      expect.soft(r.e).toBeUndefined();
      expect.soft(errors).toEqual([]);
      expect.soft(r.n).toBe({ setData: 1, setFilters: 1, destroy: 0 }[m] ?? 2);
      if (m === 'exportCSV') expect.soft(r.v).toContain('A');
    });
  test('F03 destroy → 中身・リスナー・小窓・書き足した class/style がすべて消える', async ({ open }) => {
    const { page, table: t, errors } = await open({ body: '<div id="table" class="mine other" style="color:red"></div>' });
    const before = await page.evaluate(() => ({
      h: document.querySelector('#table').outerHTML,
      b: document.body.children.length,
      hd: document.head.children.length,
    }));
    await base(page);
    await t.open('city');
    await t.call((x) => x.destroy());
    await t.settle(500);
    expect
      .soft(
        await page.evaluate(() => ({
          h: document.querySelector('#table').outerHTML,
          b: document.body.children.length,
          hd: document.head.children.length,
        })),
      )
      .toEqual(before);
    expect.soft(errors).toEqual([]);
  });
  test('F04 destroy を2回・破棄後のメソッド呼び出し', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await base(page);
    const r = await page.evaluate(async () => {
      const x = window.t;
      const out = [];
      x.destroy();
      for (const [k, ...a] of [
        ['destroy'],
        ['setData', [{ id: 1 }]],
        ['setFilters', { city: ['x'] }],
        ['clearAllFilters'],
        ['setLanguage', 'ja'],
        ['applyTheme', 'dark'],
        ['setFontSize', 'large'],
        ['exportCSV', { download: false }],
        ['getData'],
        ['showConditionalFormatting'],
      ]) {
        try {
          await x[k](...a);
        } catch (e) {
          out.push(`${k}: ${e.message}`);
        }
      }
      return out;
    });
    await t.settle(200);
    expect.soft(r).toEqual([]);
    expect.soft(await page.locator('body > *:not(#table):not(script)').count(), '破棄後に何も出さない').toBe(0);
    expect.soft(await page.locator('#table').innerHTML()).toBe('');
    expect.soft(errors).toEqual([]);
  });
  test('F05 同じ場所に2回作っても1つだけ出る', async ({ open }) => {
    const { page } = await open();
    await base(page);
    await base(page);
    expect(await page.locator('#table table').count()).toBe(1);
  });
  test('F06 同期的に2回作って最初を破棄（React StrictMode）', async ({ open }) => {
    const { page, errors } = await open();
    const n = await page.evaluate(async () => {
      const a = new window.ExceLikeTable('#table', { data: [{ id: 1 }] });
      a.destroy();
      const b = new window.ExceLikeTable('#table', { data: [{ id: 1 }] });
      window.b = b;
      await new Promise((r) => setTimeout(r, 150));
      return [document.querySelectorAll('#table table').length, document.querySelectorAll('#table tbody tr').length];
    });
    expect.soft(n).toEqual([1, 1]);
    expect.soft(errors).toEqual([]);
  });
  for (const [name, c, re] of [
    ['無いセレクタ', "'#nai'", /nai|container|not found/i],
    ['null', 'null', /container/i],
    ['undefined', 'undefined', /container/i],
    ['空文字', "''", /container/i],
    ['物', '{}', /container/i],
  ])
    test(`F07 置き場所が ${name} → 理由の分かる例外`, async ({ open }) => {
      const { page } = await open();
      const m = await page.evaluate((x) => {
        try {
          new window.ExceLikeTable((0, eval)(`(${x})`), { data: [] });
          return '例外なし';
        } catch (e) {
          return e.message;
        }
      }, c);
      expect(m).toMatch(re);
    });
  test('F08 getData は写しで、書き換えても表に影響しない・型も保つ', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(async () => {
      class P {
        constructor() {
          this.x = 1;
        }
      }
      const f = () => 1;
      const src = [{ id: 1, d: new Date(0), m: new Map([[1, 2]]), s: new Set([1]), p: new P(), f, z: undefined, nest: { a: [1] } }];
      const t = new window.ExceLikeTable('#table', { data: src });
      await new Promise((q) => setTimeout(q, 60));
      const g = t.getData();
      const o = [g[0].d instanceof Date, g[0].m instanceof Map, g[0].s instanceof Set, g[0].f === f, 'z' in g[0]];
      g[0].nest.a.push(2);
      g[0].id = 99;
      return [...o, t.getData()[0].nest.a.length, t.getData()[0].id];
    });
    expect(r).toEqual([true, true, true, true, true, 1, 1]);
  });
  test('F09 rowKey が無い・重なる・id が無い行でも全行が出る', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({ data: [{ a: 1 }, { a: 2 }, { id: 1, a: 3 }, { id: 1, a: 4 }], columns: ['a'] }));
    expect(await t.col('a')).toEqual(['1', '2', '3', '4']);
  });
  test('F10 行によって項目が違うとき、全部の項目が列になる', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({ data: [{ a: 1 }, { a: 2, b: 3 }] }));
    expect(await t.text('thead')).toContain('b');
  });
  test('F11 空で作ってから setData（列の指定なし）', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({ data: [] }));
    await t.call((x) => x.setData([{ a: 1, b: 2 }]));
    expect(await t.col('b')).toEqual(['2']);
  });
  for (const [name, d] of [
    ['undefined', 'undefined'],
    ['null', 'null'],
    ['中に null の行', '[{a:1},null,{a:2}]'],
    ['中に文字の行', "[{a:1},'x']"],
  ])
    test(`F12 data が ${name}`, async ({ open }) => {
      const { page, errors } = await open();
      const r = await page.evaluate(async (x) => {
        try {
          window.t = new window.ExceLikeTable('#table', { data: (0, eval)(`(${x})`), columns: ['a'] });
          await new Promise((q) => setTimeout(q, 80));
          return 'ok';
        } catch (e) {
          return e.message;
        }
      }, d);
      expect.soft(r === 'ok' || /data|row/.test(r), r).toBe(true);
      expect.soft(errors).toEqual([]);
      expect.soft(await page.locator('#table thead th').count()).toBe(1);
    });
  for (const [name, c] of [
    ['空の配列', '[]'],
    ['同じキーが2つ', "['a','a']"],
    ['キーなし', '[{title:"x"}]'],
    ['記号入り', '[{key:"a b\\"]\'<x>"}]'],
    ['日本語', '[{key:"名前"}]'],
    ['__proto__', "['__proto__','a']"],
    ['数のキー', '[{key:0},"a"]'],
    ['column_a', "['column_a']"],
  ])
    test(`F13 columns が ${name} → 動くか、理由の分かる例外`, async ({ open }) => {
      const { page, table: t, errors } = await open();
      const r = await page.evaluate(async (x) => {
        const cols = (0, eval)(`(${x})`);
        const k = cols[0]?.key ?? cols[0] ?? 'a';
        try {
          window.t = new window.ExceLikeTable('#table', {
            data: [
              { a: 1, [k]: 'v1' },
              { a: 2, [k]: 'v2' },
            ],
            columns: cols,
          });
          await new Promise((q) => setTimeout(q, 80));
          return 'ok';
        } catch (e) {
          return e.message;
        }
      }, c);
      if (r === 'ok') {
        expect.soft(await page.locator('#table thead th').count()).toBeGreaterThan(0);
        if (await page.locator('#table .excelike-filter').count()) {
          await page.locator('#table .excelike-filter').first().click();
          await t.settle(60);
          expect.soft(await page.locator(S.option).count(), '絞り込みの候補').toBeGreaterThan(1);
        }
      } else expect.soft(r).toMatch(/column|key/);
      expect.soft(errors.filter((e) => !e.startsWith('console.warning'))).toEqual([]);
    });
  test('F14 render / sorter / onFilter が例外を投げても、ほかの列は出る', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(async () => {
      try {
        window.t = new window.ExceLikeTable('#table', {
          data: [{ a: 1, b: 2 }],
          columns: [
            {
              key: 'a',
              render() {
                throw new Error('利用者の誤り');
              },
            },
            'b',
          ],
        });
      } catch {
        /* 例外でもよい。無言で空になるのがだめ */
      }
      await new Promise((q) => setTimeout(q, 80));
      return document.querySelector('#table').innerText;
    });
    expect(r).toContain('2');
  });
  test('F15 onFilter を渡すと、チェックした値ごとにそれで判定する', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({
      data: [
        { id: 0, v: ['a', 'b'] },
        { id: 1, v: ['b'] },
        { id: 2, v: ['c'] },
      ],
      columns: ['id', { key: 'v', onFilter: (x, row) => row.v.includes(x) }],
    }));
    await t.call((x) => x.setFilters({ v: ['b'] }));
    expect(await t.ids()).toEqual([0, 1]);
  });
  test('F16 loading: true で読み込み中と分かり、あとで外せる', async ({ open }) => {
    const { page, table: t } = await open();
    await base(page, 'loading:true');
    expect.soft(await page.locator('#table [aria-busy=true]').count()).toBeGreaterThan(0);
    expect.soft(await t.call((x) => typeof x.setLoading)).toBe('function');
  });
  test('F17 setFilters に知らない列を渡しても、ほかの絞り込みは効く', async ({ open }) => {
    const { page, table: t } = await open();
    await base(page);
    await t.call((x) => x.setFilters({ zzz: ['x'], city: ['大阪'] }));
    expect(await t.ids()).toEqual([1, 4, 7, 10]);
  });
  test('F18 setFilters({city: []}) の意味 → 絞り込まない・印なし', async ({ open }) => {
    const { page, table: t } = await open();
    await base(page);
    await t.call((x) => x.setFilters({ city: [] }));
    expect.soft(await t.rows()).toBe(10);
    expect.soft(await t.marks()).toEqual([]);
  });
  test('F19 getFilters → setFilters で元に戻せる（数の範囲・日付の範囲も）', async ({ open }) => {
    const { page, table: t } = await open();
    await base(page);
    await t.open('n');
    await t.mode('range');
    await page.fill(S.max, '3');
    await t.ok();
    const g = await t.call((x) => x.getFilters());
    expect.soft(Object.keys(g)).toContain('n');
    await t.call((x) => x.clearAllFilters());
    await t.call((x, y) => x.setFilters(y), g);
    expect.soft(await t.ids()).toEqual([0, 1, 2, 3]);
  });
  test('F20 getFilters の返り値を書き換えても表に影響しない', async ({ open }) => {
    const { page, table: t } = await open();
    await base(page);
    await t.call((x) => {
      x.setFilters({ city: ['大阪'] });
      x.getFilters().city.push('東京');
      x.setData(x.getData());
    });
    expect(await t.ids()).toEqual([1, 4, 7, 10]);
  });
  test('F21 clearFilters と clearAllFilters は同じ結果（印も）', async ({ open }) => {
    const { page, table: t } = await open();
    for (const m of ['clearFilters', 'clearAllFilters']) {
      await base(page);
      await t.call((x) => x.setFilters({ city: ['大阪'] }));
      await t.open('n');
      await t.mode('range');
      await page.fill(S.max, '3');
      await t.ok();
      await t.call((x, k) => x[k](), m);
      expect.soft([await t.rows(), await t.marks()], m).toEqual([10, []]);
      await page.reload();
    }
  });
  test('F22 状態の変化を受け取る方法がある（絞り込み・並べ替え・ページ）', async ({ open }) => {
    const { page, table: t } = await open();
    await base(page, 'onChange:(state, names) => (window.seen ??= []).push([names, state])');
    await t.call((x) => x.setFilters({ city: ['大阪', '東京'] }));
    await t.sort('n', 2);
    await t.call((x) => x.setState({ page: 1 }));
    const seen = await page.evaluate(() => window.seen);
    expect.soft(seen.map(([names]) => names[0])).toEqual(['filters', 'sort', 'sort']);
    expect.soft(seen[2][1].sort).toEqual({ column: 'n', direction: 'desc' });
    expect.soft(seen[2][1].filters).toEqual({ city: ['大阪', '東京'] });
  });
  for (const [name, o] of [
    ['bordered:false', 'bordered:false'],
    ['size:small', "size:'small'"],
    ['size:large', "size:'large'"],
  ])
    test(`F23 ${name} で見た目が変わる`, async ({ open }) => {
      const { page } = await open();
      const css = () =>
        page.$eval('#table tbody td', (e) => {
          const c = getComputedStyle(e);
          return [c.borderRightWidth, c.padding, c.fontSize].join();
        });
      await base(page, 'persistSettings:false');
      const a = await css();
      await page.reload();
      await base(page, `persistSettings:false,${o}`);
      expect(await css()).not.toBe(a);
    });
  test('F24 hidden:true の列は出ず、width はそのとおりの幅', async ({ open }) => {
    const { page } = await open();
    await base(page, "columns:[{key:'id',width:77},{key:'city',width:300},{key:'n',hidden:true}]");
    expect(await page.$$eval('#table th', (e) => e.map((x) => [x.querySelector('[data-column]').dataset.column, x.offsetWidth]))).toEqual([
      ['id', 77],
      ['city', 300],
    ]);
  });
  test('F25 pinned:true の列は左に固定され、横にスクロールしても見える', async ({ open }) => {
    const { page } = await open({ body: '<div id="table" style="width:400px"></div>' });
    await base(page, "columns:['id','city',{key:'n',pinned:true,width:80}]");
    await page.evaluate(() => {
      for (const e of document.querySelectorAll('#table *')) if (e.scrollWidth > e.clientWidth + 5) e.scrollLeft = 300;
    });
    const x = await page.$eval(
      '#table td[data-column=n]',
      (e) => e.getBoundingClientRect().left - document.querySelector('#table').getBoundingClientRect().left,
    );
    expect(x).toBeLessThan(5);
  });
  test('F26 設定の見た目（⚙️の項目）を外す指定がある', async ({ open }) => {
    const { page } = await open();
    await base(page, 'menu:false');
    expect(await page.locator(S.menu).count()).toBe(0);
  });
});
