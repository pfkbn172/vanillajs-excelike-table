// G. 条件付き書式  I. CSV
import { test, expect } from './driver.js';
const OPS = {
  equals: (a, b) => a === b,
  'not-equals': (a, b) => a !== b,
  greater: (a, b) => a > b,
  'greater-equal': (a, b) => a >= b,
  less: (a, b) => a < b,
  'less-equal': (a, b) => a <= b,
};
const NUM = [9, 10, 11, -1, 0, null, '10', 10.5];
const DAY = ['2026-01-09', '2026-01-10', '2026-01-11', '', null];
const paint = (page) =>
  page.$$eval('#table td[data-column=v]', (e) => e.flatMap((x, i) => (getComputedStyle(x).backgroundColor === 'rgb(255, 0, 0)' ? [i] : [])));
const rule = (t, column, operator, value, dataType, more = {}) =>
  t.call(
    async (x, a) => {
      x.setRules([...x.getRules(), a]);
      await new Promise((q) => setTimeout(q, 200));
      return true;
    },
    { name: 'r', condition: { column, operator, value, dataType }, format: { backgroundColor: '#ff0000' }, ...more },
  );
test.describe('G 条件付き書式', () => {
  for (const [op, f] of Object.entries(OPS)) {
    test(`G01 数 ${op} 10（9・10・11 の境目、空は当てはめない）`, async ({ open }) => {
      const { page, table: t } = await open();
      await t.values(NUM);
      await rule(t, 'v', op, '10', 'number');
      expect(await paint(page)).toEqual(NUM.flatMap((v, i) => (v !== null && f(Number(v), 10) ? [i] : [])));
    });
    test(`G02 日付 ${op} 1/10（空は当てはめない）`, async ({ open }) => {
      const { page, table: t } = await open();
      await t.values(DAY);
      await rule(t, 'v', op, '2026-01-10', 'date');
      expect(await paint(page)).toEqual(DAY.flatMap((v, i) => (v && f(v, '2026-01-10') ? [i] : [])));
    });
  }
  for (const [op, w] of [
    ['equals', [0]],
    ['not-equals', [1, 2]],
    ['contains', [0, 1]],
    ['not-contains', [2]],
  ])
    test(`G03 文字 ${op}`, async ({ open }) => {
      const { page, table: t } = await open();
      await t.values(['東京', '東京都', '大阪']);
      await rule(t, 'v', op, '東京', 'text');
      expect(await paint(page)).toEqual(w);
    });
  test('G04 比べる値が 0', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(NUM);
    await rule(t, 'v', 'less', 0, 'number');
    expect(await paint(page)).toEqual([3]);
  });
  test('G05 行に塗る', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values([1, 20]);
    await rule(t, 'v', 'greater', '10', 'number', { applyTo: 'row' });
    expect(await page.$$eval('#table tbody td', (e) => e.map((x) => getComputedStyle(x).backgroundColor === 'rgb(255, 0, 0)'))).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
  });
  test('G06 比べる値を直すと塗り直される', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values([5, 15, 25]);
    await rule(t, 'v', 'greater', '10', 'number');
    await t.call((x) => {
      x.setRules(x.getRules().map((r) => ({ ...r, value: '20' })));
    });
    await t.settle(300);
    expect(await paint(page)).toEqual([2]);
  });
  test('G07 消すと元の色に戻る', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values([5, 15]);
    await rule(t, 'v', 'greater', '10', 'number');
    await t.call((x) => x.setRules([]));
    await t.settle(300);
    expect(await paint(page)).toEqual([]);
  });
  test('G08 2つ当てはまるとき、上の規則が勝つ', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values([15]);
    await rule(t, 'v', 'greater', '10', 'number');
    await rule(t, 'v', 'greater', '5', 'number', { format: { backgroundColor: '#0000ff' } });
    expect(await paint(page)).toEqual([0]);
  });
  test('G09 列の名前が column_ で始まる規則があっても、ほかの規則は効く', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(() => ({ data: [{ v: 15, column_a: 1 }] }));
    await rule(t, 'v', 'greater', '10', 'number');
    await rule(t, 'column_a', 'equals', '1', 'number');
    expect(await paint(page)).toEqual([0]);
  });
  test('G10 表示用に render した列は、元の値で比べる', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(() => ({ data: [{ v: 1500 }, { v: 5 }], columns: [{ key: 'v', render: (x) => `¥${x.toLocaleString()} 円` }] }));
    await rule(t, 'v', 'greater', '100', 'number');
    expect(await paint(page)).toEqual([0]);
  });
  for (const [name, go] of [
    ['並べ替え', (x) => x.sort('v', 'desc')],
    ['絞り込み', (x) => x.setFilters({ w: ['w1'] })],
    [
      'データの入れ替え',
      (x) =>
        x.setData([
          { id: 0, v: 99, w: '' },
          { id: 1, v: 1, w: '' },
        ]),
    ],
    ['テーマ', (x) => x.applyTheme('dark')],
    ['行の高さ', (x) => x.setCellPadding('wide')],
    ['言語', (x) => x.setLanguage('ja')],
  ])
    test(`G11 ${name}のあとも正しい行に塗られる`, async ({ open }) => {
      const { page, table: t } = await open();
      await t.values([5, 15, 25, 3]);
      await rule(t, 'v', 'greater', '10', 'number');
      await t.call(go);
      await t.settle(400);
      const want = (await t.col('v')).flatMap((v, i) => (Number(v) > 10 ? [i] : []));
      expect(await paint(page)).toEqual(want);
    });
  test('G12 画面から作って保存 → 塗られ、再読込しても残る', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await t.values([5, 15]);
    await t.menu('rules');
    await page.click('[data-dialog=rules] [data-role=add]');
    await page.selectOption('[data-dialog=rule] [data-role=column]', 'v');
    await page.selectOption('[data-dialog=rule] [data-role=operator]', 'greater');
    await page.fill('[data-dialog=rule] [data-role=value]', '10');
    await page.fill('[data-dialog=rule] [data-role=background]', '#ff0000');
    await page.click('[data-dialog=rule] .is-primary');
    await t.settle(300);
    expect.soft(await paint(page)).toEqual([1]);
    expect.soft(await page.locator('.excelike-rule').count()).toBe(1);
    await page.reload();
    await t.values([5, 15]);
    await t.settle(300);
    expect.soft(await paint(page), '再読込後').toEqual([1]);
    expect.soft(errors).toEqual([]);
  });
  test('G13 上限（100件）と、超えたときの説明', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values([1]);
    const n = await t.call(async (x) => {
      for (let i = 0; i < 101; i++) {
        try {
          x.setRules([
            ...x.getRules(),
            { name: `r${i}`, condition: { column: 'v', operator: 'equals', value: '1', dataType: 'number' }, format: {} },
          ]);
        } catch (e) {
          if (!/100/.test(e.message)) throw e;
        }
      }
      return x.getRules().length;
    });
    expect.soft(n).toBe(100);
    await t.menu('rules');
    expect.soft(await page.locator('[data-dialog=rules] [data-role=add]').isDisabled(), '追加は押せない').toBe(true);
    expect.soft(await page.innerText('[data-dialog=rules]'), '理由が出ている').toContain('100');
  });
  test('G14 導入先のモーダル（.excelike-dialog）を消さない', async ({ open }) => {
    const { page, table: t } = await open({
      body: '<div id="table"></div><div class="modal-overlay" id="mine" style="display:none">導入先の画面</div>',
    });
    await t.values([1]);
    await t.menu('rules');
    await t.settle(50);
    expect(await page.locator('#mine').count()).toBe(1);
  });
  test('G15 2つの表の規則が混ざらない', async ({ open }) => {
    const { page } = await open({ body: '<div id="table"></div><div id="b"></div>' });
    const r = await page.evaluate(async () => {
      const w = (n) => new Promise((q) => setTimeout(q, n));
      const a = new window.ExceLikeTable('#table', { data: [{ v: 1 }] });
      const b = new window.ExceLikeTable('#b', { data: [{ v: 1 }] });
      await w(100);
      a.setRules([{ column: 'v', value: '1', format: { backgroundColor: '#ff0000' } }]);
      await w(300);
      return [...document.querySelectorAll('td')].map((x) => getComputedStyle(x).backgroundColor === 'rgb(255, 0, 0)').concat(b.getRules().length);
    });
    expect(r).toEqual([true, false, 0]);
  });
  test('G16 Escape で閉じる・開いた所にフォーカスが戻る', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values([1]);
    await t.menu('rules');
    await page.keyboard.press('Escape');
    expect.soft(await page.locator('[data-dialog=rules]').count()).toBe(0);
    expect.soft(await page.evaluate(() => document.activeElement?.matches('.excelike-menu-btn'))).toBe(true);
  });
});
const parse = (s) => {
  const rows = [[]];
  let f = '';
  let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      rows.at(-1).push(f);
      f = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      rows.at(-1).push(f);
      f = '';
      rows.push([]);
    } else f += c;
  }
  if (f || rows.at(-1).length) rows.at(-1).push(f);
  return rows.filter((r) => r.length);
};
const csv = async (t) => parse(await t.call((x) => x.exportCSV({ download: false })));
test.describe('I CSV', () => {
  for (const [name, v, w = v] of [
    ['カンマ', 'a,b'],
    ['引用符', '"x" と "y"'],
    ['改行', 'a\nb'],
    ['CRLF', 'a\r\nb'],
    ['先頭と末尾の空白', ' a '],
    ['& < >', '<b>&amp;</b> & <'],
    ['絵文字', '👍🏽'],
    ['数', 1234.5, '1234.5'],
    ['負の数', -5, '-5'],
    ['0', 0, '0'],
    ['真偽', false, 'false'],
    ['空', null, ''],
    ['undefined', undefined, ''],
    ['先頭0のコード', '00123'],
  ])
    test(`I01 ${name} が、読み戻して同じ`, async ({ open }) => {
      const { table: t } = await open();
      await t.values([v]);
      expect((await csv(t))[1][1]).toBe(w);
    });
  for (const v of ['=1+1', '+1+1', '-1+1', '@SUM(A1)', '\t=1', '\r=1', ' =1+1', '＝1+1', '=cmd|" /C calc"!A0'])
    test(`I02 数式になる文字 ${JSON.stringify(v)} は無害化される`, async ({ open }) => {
      const { table: t } = await open();
      await t.values([v]);
      expect((await csv(t))[1][1]).not.toMatch(/^[=+\-@\t\r]/);
    });
  for (const v of ['+81-90-1234-5678', '-', '-5', '@tanaka'])
    test(`I03 数式でないものの中身が残る ${v}`, async ({ open }) => {
      const { table: t } = await open();
      await t.values([v]);
      expect((await csv(t))[1][1].replace(/^'/, '')).toBe(v);
    });
  test('I04 列名の数式も無害化', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({ data: [{ a: 1 }], columns: [{ key: 'a', title: '=HYPERLINK("x")' }] }));
    expect((await csv(t))[0][0]).not.toMatch(/^=/);
  });
  test('I05 render した列は見たままの文字（&amp; に化けない）', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({ data: [{ a: 'x' }], columns: [{ key: 'a', render: () => '<b>A &amp; B</b><br>次' }] }));
    expect((await csv(t))[1][0]).toMatch(/^A & B\s*次$/);
  });
  test('I05 render と format の両方 → 画面は render、一覧と CSV は format', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(() => ({ data: [{ a: 'late' }, { a: '' }, { a: 'soon' }], columns: [{ key: 'a', render: (v) => `<b>3日超過 ${v}</b>`, format: (v) => ({ late: '期限切れ', soon: '7日以内' })[v] }] }));
    expect.soft((await csv(t)).slice(1).map((r) => r[0])).toEqual(['期限切れ', '', '7日以内']);
    expect.soft(await page.locator('#table tbody td').first().textContent()).toBe('3日超過 late');
    await page.locator('#table .excelike-filter').click();
    expect.soft((await t.options()).map((o) => o.label).sort()).toEqual(['(Blank)', '7日以内', '期限切れ'].sort());
  });
  test('I06 Date型は読める日付', async ({ open }) => {
    const { table: t } = await open();
    await t.values([new Date(2026, 0, 5)]);
    expect((await csv(t))[1][1]).toMatch(/2026.0?1.0?5/);
  });
  test('I07 絞り込み・並べ替え・隠した列・固定の順のまま全ページ', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({
      data: Array.from({ length: 30 }, (_, i) => ({ id: i, g: i % 2, h: 'x', p: 'p' })),
      columns: ['id', 'g', { key: 'h', hidden: true }, { key: 'p', pinned: true }],
    }));
    await t.call((x) => {
      x.setFilters({ g: [1] });
      x.sort('id', 'desc');
    });
    const r = await csv(t);
    expect.soft(r[0]).toEqual(['p', 'id', 'g']);
    expect.soft(r.slice(1).map((x) => Number(x[1]))).toEqual(Array.from({ length: 15 }, (_, i) => 29 - 2 * i));
  });
  test('I08 0件でも列名は出る', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({ data: [], columns: ['a', 'b'] }));
    expect(await csv(t)).toEqual([['a', 'b']]);
  });
  test('I09 ダウンロード: 名前・BOM・拡張子', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(['東京']);
    const [d] = await Promise.all([page.waitForEvent('download'), t.menu('csv')]);
    const { readFileSync } = await import('node:fs');
    expect.soft(d.suggestedFilename()).toBe('table.csv');
    expect.soft([...readFileSync(await d.path()).subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });
});
