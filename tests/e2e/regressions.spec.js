// Q. 独立した探索で見つかったもの（A〜P の表に無かった組み合わせ）
import { test, expect, S, Table } from './driver.js';
const D = {
  data: [
    { id: 0, c: 'x', n: 1, d: '2026-01-05' },
    { id: 1, c: 'y', n: 2, d: '2026-02-05' },
    { id: 2, c: 'x', n: 3, d: '2026-02-06' },
  ],
};
const mk = (t, more = '') => t.mount(([d, m]) => ({ ...JSON.parse(d), ...(0, eval)(`({${m}})`) }), [JSON.stringify(D), more]);
const bg = (page, k) => page.$$eval(`#table td[data-column=${k}]`, (e) => e.map((x) => getComputedStyle(x).backgroundColor === 'rgb(255, 0, 0)'));
const rule = (t, c, format = { backgroundColor: '#ff0000' }, more = {}) =>
  t.call(
    async (x, a) => {
      x.setRules([...x.getRules(), a]);
      await new Promise((q) => setTimeout(q, 200));
    },
    { name: 'r', condition: { dataType: 'number', ...c }, format, ...more },
  );
test.describe('Q 探索で見つかったもの', () => {
  test('Q01 列の幅は指定どおり（指定なしは150）', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t, 'fillWidth:false');
    expect(await page.$$eval('#table th', (e) => e.map((x) => x.offsetWidth))).toEqual([150, 150, 150, 150]);
  });
  test('Q02 日付: 全部外して月を1つ選ぶ → OK を押せる', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.open('d');
    await page.click('.excelike-btn[data-expand=month]');
    await t.all(false);
    await page.locator('[data-level=month] input').first().check();
    await t.settle();
    expect(await page.locator(S.ok).isEnabled()).toBe(true);
  });
  test('Q03 日付: ▶で開いて月を外して OK → その月だけ消える', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.open('d');
    await page.locator('[data-level=year] .excelike-expand').first().click();
    await t.settle();
    await page.locator('[data-level=month] input').first().uncheck();
    await t.settle();
    await t.ok();
    expect(await t.ids()).toEqual([1, 2]);
  });
  test('Q04 外して待ってから取消 → 再読込しても元のまま', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.open('c');
    await t.toggle(0, false);
    await t.settle(1300);
    await t.cancel();
    await t.settle(300);
    await page.reload();
    await mk(t);
    await t.settle(100);
    expect(await t.ids()).toEqual([0, 1, 2]);
  });
  test('Q05 clearFilters のあと再読込しても戻らない', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.open('c');
    await t.toggle(0, false);
    await t.ok();
    await t.settle(1300);
    await t.call((x) => x.clearFilters());
    await t.settle(1300);
    await page.reload();
    await mk(t);
    await t.settle(100);
    expect(await t.ids()).toEqual([0, 1, 2]);
  });
  test('Q06 導入先があとから初期値を変えたら、触っていない人には届く', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.settle(1200);
    await page.reload();
    await mk(t, "locale:'ja',columns:['id',{key:'c',width:300,pinned:true}],fillWidth:false,pagination:{pageSize:2}");
    await t.settle(100);
    expect.soft(await t.text(S.pager)).toMatch(/件/);
    expect.soft(await t.rows()).toBe(2);
    expect.soft(await page.$$eval('#table th', (e) => e.map((x) => x.offsetWidth))).toEqual([300, 150]);
  });
  test('Q07 並べ替えだけした人にも、変えていない項目の新しい初期値が届く', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.sort('n', 2);
    await t.settle(1300);
    await page.reload();
    await mk(t, "locale:'ja',pagination:{pageSize:2}");
    await t.settle(100);
    expect.soft(await t.text(S.pager)).toMatch(/件/);
    expect.soft(await t.ids(), '並べ替えは残る').toEqual([2, 1]);
  });
  test('Q08 setFilters に配列でない値 → そのあと再読込しても表は出る', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.call((x) => {
      try {
        x.setFilters({ c: 'x' });
      } catch {
        /* 例外でもよい */
      }
    });
    await t.settle(1300);
    await page.reload();
    await mk(t);
    await t.settle(150);
    expect.soft(await t.rows()).toBeGreaterThan(0);
    expect.soft(await page.locator(S.menu).count()).toBe(1);
  });
  test('Q09 new の直後の setFilters は、保存された絞り込みに勝つ', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.open('c');
    await t.toggle(0, false);
    await t.ok();
    await t.settle(1300);
    await page.reload();
    await page.evaluate(async (d) => {
      window.t = new window.ExceLikeTable('#table', JSON.parse(d));
      window.t.setFilters({ c: ['x'] });
      await new Promise((r) => setTimeout(r, 200));
    }, JSON.stringify(D));
    expect(await t.ids()).toEqual([0, 2]);
  });
  test('Q10 保存を消したら、導入先が決めた固定列に戻る', async ({ open }) => {
    const { page, table: t } = await open();
    const o = "columns:['id',{key:'c',pinned:true}]";
    await mk(t, o);
    await t.sort('id');
    await t.settle(1300);
    await t.menu('reset');
    await page.click('[data-dialog=reset] .is-primary');
    await t.settle(900);
    await page.waitForLoadState();
    if (!(await page.evaluate(() => Boolean(window.t)))) await mk(t, o);
    await t.settle(100);
    expect(await page.locator('#table th.is-pinned').count()).toBe(1);
  });
  test('Q11 条件付き書式を続けて2回編集 → 見えている画面の内容で保存', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await rule(t, { column: 'n', operator: 'less', value: '2' });
    await t.menu('rules');
    for (const n of ['2', '3']) {
      await page.locator('[data-role=edit]').first().click();
      await t.settle(80);
      await page.locator('[data-dialog=rule] [data-role=value]').last().fill(n);
      await page.locator('[data-dialog=rule] .is-primary').last().click();
      await t.settle(200);
    }
    expect.soft(await t.call((x) => x.getRules()[0].value)).toBe('3');
    expect.soft(await page.locator('[data-dialog=rule]').count()).toBe(0);
  });
  test('Q12 行の規則は、条件の列を隠しても塗られる', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await rule(t, { column: 'n', operator: 'less', value: '2' }, undefined, { applyTo: 'row' });
    await t.call((x) => x.setState({ hidden: ['n'] }));
    await t.settle(300);
    expect(await bg(page, 'c')).toEqual([true, false, false]);
  });
  test('Q13 背景だけの規則でも、その背景の上で文字が読める', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.call((x) => x.applyTheme('dark'));
    const c = () =>
      page.$$eval('#table td[data-column=n]', (e) =>
        e.map((x) => [getComputedStyle(x).backgroundColor, getComputedStyle(x).color].join()).filter((x) => x.startsWith('rgb(255, 224, 138)')),
      );
    await t.menu('rules');
    await page.click('[data-dialog=rules] [data-role=add]');
    await page.selectOption('[data-dialog=rule] [data-role=column]', 'n');
    await page.fill('[data-dialog=rule] [data-role=value]', '1');
    await page.click('[data-dialog=rule] .is-primary');
    await t.settle(300);
    expect(await c()).toEqual(['rgb(255, 224, 138),rgb(31, 31, 31)']);
  });
  for (const w of [
    ['空白', null],
    ['文字', 'N/A'],
  ])
    test(`Q14 「10未満」は${w[0]}のセルに当てはめない`, async ({ open }) => {
      const { page, table: t } = await open();
      await t.values([w[1], 5, 20]);
      await rule(t, { column: 'v', operator: 'less', value: '10' });
      expect(await bg(page, 'v')).toEqual([false, true, false]);
    });
  test('Q15 編集中の Esc は編集だけ閉じる', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.menu('rules');
    await page.click('[data-dialog=rules] [data-role=add]');
    await page.keyboard.press('Escape');
    expect.soft(await page.locator('[data-dialog=rule]').count()).toBe(0);
    expect.soft(await page.locator('[data-dialog=rules]').count()).toBe(1);
  });
  test('Q16 色は選んで決める（色の書き間違いが起きない）', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await mk(t);
    await t.menu('rules');
    await page.click('[data-dialog=rules] [data-role=add]');
    expect.soft(await page.getAttribute('[data-dialog=rule] [data-role=background]', 'type')).toBe('color');
    expect.soft(errors).toEqual([]);
  });
  for (const n of [7, 25, 100])
    test(`Q17 件数 ${n} が選択欄に出る`, async ({ open }) => {
      const { page, table: t } = await open();
      await mk(t, `pagination:{pageSize:${n}}`);
      expect(await page.inputValue(S.size)).toBe(String(n));
    });
  test('Q18 長い文字の吹き出しが、データの入れ替えで残らない', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(() => ({ data: [{ a: '長い文字'.repeat(60) }] }));
    await page.hover('#table td');
    await t.settle(900);
    const n = await page.locator('body > *').count();
    await t.call((x) => x.setData([{ a: 1 }]));
    await page.mouse.move(900, 700);
    await t.settle(500);
    expect(await page.locator('body > [class*=tooltip]:visible').count(), `要素 ${n}`).toBe(0);
  });
  for (const k of ['a"b', "a'b", 'a\\b', 'constructor', 'a.b'])
    test(`Q19 列のキー ${k} で絞り込める`, async ({ open }) => {
      const { table: t, page, errors } = await open();
      await t.mount((x) => ({ data: [{ [x]: 'p' }, { [x]: 'q' }] }), k);
      await page.locator('#table .excelike-filter').click();
      await t.settle(80);
      await t.toggle(0, false);
      await t.ok();
      expect.soft(await t.rows()).toBe(1);
      expect.soft(await page.locator(S.pop).count()).toBe(0);
      expect.soft(errors).toEqual([]);
    });
  test('Q20 Shadow DOM の中で⚙️メニューが開く', async ({ open }) => {
    const { page } = await open({ body: '<div id="h"></div>' });
    await page.evaluate(async () => {
      const r = document.querySelector('#h').attachShadow({ mode: 'open' });
      r.innerHTML = '<link rel="stylesheet" href="/t.css"><div id="in"></div>';
      window.t = new window.ExceLikeTable(r.querySelector('#in'), { data: [{ v: 'a' }] });
      await new Promise((q) => setTimeout(q, 150));
    });
    await page.locator('#h .excelike-menu-btn').click();
    await expect(page.locator('#h [data-action=csv]')).toBeVisible();
  });
  test('Q21 消去の確認を取消 → Esc で例外が出ない', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await mk(t);
    await t.menu('reset');
    await page.click('[data-dialog=reset] .excelike-btn:not(.is-primary)');
    await t.settle(50);
    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);
  });
  test('Q22 「2024」と「20245」の件数が別', async ({ open }) => {
    const { table: t } = await open();
    await t.values(['a', '2024', '20245']);
    await t.open();
    expect((await t.options()).filter((o) => /^2024/.test(o.label)).map((o) => o.count)).toEqual(['(1)', '(1)']);
  });
  test('Q23 storageAdapter が返ってこなくても、表は出る', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t, 'storageAdapter:{save:async()=>true,load:()=>new Promise(()=>{}),remove:async()=>true,isAvailable:()=>true}');
    await t.settle(2500);
    expect(await t.rows()).toBe(3);
    expect(await page.locator(S.menu).count()).toBe(1);
  });
  test('Q24 数の欄に手で 45 と打つと 45 になる', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values([10, 20, 40, 55]);
    await t.open();
    await t.mode('range');
    await page.fill(S.min, '20');
    await page.locator(S.max).fill('');
    await page.locator(S.max).pressSequentially('45');
    expect.soft(await page.inputValue(S.max)).toBe('45');
    await t.ok();
    expect.soft(await t.ids()).toEqual([1, 2]);
  });
  test('Q25 数の範囲で絞った列に setFilters → 後から指定した方が効く', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.open('n');
    await t.mode('range');
    await page.fill(S.max, '2');
    await t.ok();
    await t.call((x) => x.setFilters({ n: [3] }));
    expect(await t.ids()).toEqual([2]);
  });
  test('Q26 日付の範囲の終わりの日は、その日の夜も入る', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values(['2026-03-30T08:00', '2026-03-31T20:00', '2026-04-01T00:00']);
    await t.open();
    await t.mode('range');
    await page.fill(S.from, '2026-03-30');
    await page.fill(S.to, '2026-03-31');
    await t.ok();
    expect(await t.ids()).toEqual([0, 1]);
  });
  test('Q27 2つの表: 2つ目の小窓は、2つ目の見出しの下に出る', async ({ open }) => {
    const { page } = await open({ viewport: { width: 1200, height: 1100 }, body: '<div id="table"></div><div id="b"></div>' });
    const [a, b] = [new Table(page), new Table(page, '#b')];
    await a.values([1, 2, 3], { table: { pagination: {} } });
    await b.values(['x', 'y'], { table: { pagination: {} } });
    await b.open();
    const p = await page.locator(S.pop).boundingBox();
    const h = await page.locator('#b .excelike-filter[data-column=v]').boundingBox();
    expect(Math.abs(p.y - h.y - h.height)).toBeLessThan(30);
  });
  test('Q28 固定した列にもテーマの色が効く', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t, "columns:[{key:'id',pinned:true},'c']");
    await t.call((x) => x.applyTheme('dark'));
    expect(await page.$$eval('#table tbody tr:first-child td', (e) => new Set(e.map((x) => getComputedStyle(x).backgroundColor)).size)).toBe(1);
  });
});
