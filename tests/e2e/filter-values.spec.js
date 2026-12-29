// A. 値を選ぶ絞り込み — データの型 × 操作。期待値は「候補の文字」だけから計算する（製品のコードは使わない）。
import { test, expect, S } from './driver.js';
const U = undefined;
const DATA = {
  文字: ['A', 'B', 'A', 'C'],
  '文字・先頭が空文字': ['', '東京', '大阪', null, '東京'],
  '文字・先頭がnull': [null, 'x', 'y'],
  '文字・途中が空': ['x', U, 'y', '', null],
  整数: [28, 32, 40, 28],
  '整数・先頭が空': [null, 3, 1, 3, U, ''],
  '0と負': [0, -1, 0, 5],
  小数: [0.1, 0.2, 0.3, 1.005],
  極小と極大: [1e-7, 1.5e-7, 1e21, 3],
  数字の文字列: ['10', '9', '100', '', '9'],
  先頭0のコード: ['001', '1', '01', '1'],
  真偽: [true, false, true],
  真偽と文字: ['x', true, false],
  数と文字が混在: [1, 'a', 2, 'b'],
  文字のあとに数: ['a', 1, 'b', 2],
  大文字小文字: ['a', 'A', 'b'],
  前後の空白: ['a', 'a ', ' a'],
  記号: ['<b>x</b>', '"q"', "it's", 'a&b', '&amp;'],
  絵文字と全角: ['😀', '１２', '髙', 'ｱ'],
  '"null"という文字': ['null', 'A', null, 'undefined'],
  '"__all__"という文字': ['__all__', 'A', 'B'],
  改行と長文: ['a\nb', 'x'.repeat(300), 'c'],
  電話番号: ['090-1234-5678', '06-1111-2222', ''],
  年だけの文字: ['2024', '2025', '2026'],
  百分率と通貨の文字: ['10%', '¥1,000', '5%'],
};
const blank = (v) => v === null || v === U || v === '';
const text = (v) => (blank(v) ? '(Blank)' : String(v));
const norm = (s) => s.replace(/\s+/g, ' ').trim();
for (const [name, vals] of Object.entries(DATA)) {
  // 大文字と小文字だけの違いは、Excel と同じく1つの候補（先に出てきた書き方で出る）。
  const label = (v) => vals.map(text).find((l) => l.toLowerCase() === text(v).toLowerCase());
  const labels = [...new Set(vals.map(label))];
  const all = vals.map((_, i) => i);
  const keep = (f) => all.filter((i) => f(label(vals[i])));
  const first = labels.find((l) => l !== '(Blank)');
  const at = async (t, l) => {
    const o = await t.options();
    const hit = o.find((x) => x.label === l) ?? o.find((x) => norm(x.label) === norm(l) && !labels.some((m) => m !== l && norm(m) === norm(x.label)));
    expect(hit, `候補に「${l.slice(0, 20)}」がある（実際: ${o.map((x) => x.label.slice(0, 20)).join(' | ')}）`).toBeTruthy();
    return hit.i;
  };
  test.describe(`A ${name}`, () => {
    let t;
    let page;
    test.beforeEach(async ({ open }) => {
      ({ page, table: t } = await open());
      await t.values(vals);
    });
    test('A01 候補の数と件数が合う', async () => {
      await t.open();
      await t.mode('values');
      const o = await t.options();
      expect.soft(o.length, '候補の数').toBe(labels.length);
      for (const l of labels) {
        const x = o.find((y) => y.label === l);
        if (x) expect.soft(x.count, `「${l.slice(0, 20)}」の件数`).toBe(`(${vals.filter((v) => label(v) === l).length})`);
      }
      expect
        .soft(
          o.every((x) => x.checked),
          '最初は全部チェック',
        )
        .toBe(true);
    });
    test('A02 何も変えずOK → 絞り込まれない・新しい値の行も出る', async () => {
      await t.open();
      await t.ok();
      expect.soft(await t.ids()).toEqual(all);
      expect.soft(await t.marks(), '印').toEqual([]);
      await t.call((x) => x.setData([...x.getData(), { id: 99, v: '新しい値', w: 'w0' }]));
      expect.soft(await t.ids(), '新しい値の行').toContain(99);
    });
    test('A03 値を選ぶ側で何も変えずOK', async () => {
      await t.open();
      await t.mode('values');
      await t.ok();
      expect.soft(await t.ids()).toEqual(all);
      expect.soft(await t.marks()).toEqual([]);
    });
    test('A04 1つ外してOK → 印・開き直し・再読込', async () => {
      const want = keep((l) => l !== first);
      await t.open();
      await t.mode('values');
      await t.toggle(await at(t, first), false);
      await t.ok();
      expect.soft(await t.ids(), '行').toEqual(want);
      expect.soft(await t.marks(), '印').toEqual(['v']);
      await t.open();
      expect
        .soft(
          (await t.options()).filter((o) => !o.checked).map((o) => norm(o.label)),
          '開き直した時に外れている候補',
        )
        .toEqual([norm(first)]);
      await t.cancel();
      expect.soft(await t.ids(), '開いて取消したあと').toEqual(want);
      await t.settle(1200);
      await page.reload();
      await t.values(vals);
      expect.soft(await t.ids(), '再読込後').toEqual(want);
      expect.soft(await t.marks(), '再読込後の印').toEqual(['v']);
    });
    test('A05 1つだけ選ぶ', async () => {
      await t.open();
      await t.mode('values');
      await t.all(false);
      await t.toggle(await at(t, first), true);
      await t.ok();
      expect(await t.ids()).toEqual(keep((l) => l === first));
    });
    test('A06 全部外すとOKを押せない', async () => {
      await t.open();
      await t.mode('values');
      await t.all(false);
      await expect(page.locator(S.ok)).toBeDisabled();
    });
    test('A07 外して取消 → 元どおり', async () => {
      await t.open();
      await t.mode('values');
      await t.toggle(await at(t, first), false);
      await t.cancel();
      expect.soft(await t.ids()).toEqual(all);
      expect.soft(await t.marks()).toEqual([]);
    });
    test('A08 外してEsc → 取消と同じ', async () => {
      await t.open();
      await t.mode('values');
      await t.toggle(await at(t, first), false);
      await page.keyboard.press('Escape');
      await t.settle();
      expect.soft(await t.ids()).toEqual(all);
      expect.soft(await t.marks()).toEqual([]);
    });
    test('A09 外して小窓の外を押す → 取消と同じ', async () => {
      await t.open();
      await t.mode('values');
      await t.toggle(await at(t, first), false);
      await page.mouse.click(1150, 780);
      await t.settle();
      expect.soft(await t.ids()).toEqual(all);
      expect.soft(await t.marks()).toEqual([]);
    });
    test('A10 絞ってから「この列を解除」', async () => {
      await t.open();
      await t.mode('values');
      await t.toggle(await at(t, first), false);
      await t.ok();
      await t.open();
      await t.clear();
      expect.soft(await t.ids()).toEqual(all);
      expect.soft(await t.marks()).toEqual([]);
    });
    test('A11 絞ってから全選択でOK → 解除と同じ', async () => {
      await t.open();
      await t.mode('values');
      await t.toggle(await at(t, first), false);
      await t.ok();
      await t.open();
      await t.mode('values');
      await t.all(true);
      await t.ok();
      expect.soft(await t.ids()).toEqual(all);
      expect.soft(await t.marks()).toEqual([]);
    });
    test('A12 検索して出た候補だけでOK', async () => {
      const q = first.split('\n')[0].slice(0, 40);
      await t.open();
      await t.mode('values');
      await page.locator(`${S.search}:visible`).fill(q);
      await t.settle();
      await t.ok();
      expect(await t.ids()).toEqual(keep((l) => l.toLowerCase().includes(q.toLowerCase().trim())));
    });
    test('A13 当たらない検索 → 元に戻すと元の選択', async () => {
      await t.open();
      await t.mode('values');
      const s = page.locator(`${S.search}:visible`);
      await s.fill('該当なしの言葉');
      await t.settle();
      await s.fill('');
      await t.settle();
      const o = await t.options();
      expect
        .soft(
          o.every((x) => x.checked),
          '検索を消したら全部チェックに戻る',
        )
        .toBe(true);
      await t.cancel();
      expect.soft(await t.ids()).toEqual(all);
    });
    if (labels.includes('(Blank)')) {
      test('A14 空だけ外す', async () => {
        await t.open();
        await t.mode('values');
        await t.toggle(await at(t, '(Blank)'), false);
        await t.ok();
        expect(await t.ids()).toEqual(keep((l) => l !== '(Blank)'));
      });
      test('A15 空だけ残す → 開き直し・再読込', async () => {
        const want = keep((l) => l === '(Blank)');
        await t.open();
        await t.mode('values');
        await t.all(false);
        await t.toggle(await at(t, '(Blank)'), true);
        await t.ok();
        expect.soft(await t.ids()).toEqual(want);
        await t.open();
        expect
          .soft(
            (await t.options()).filter((o) => o.checked).map((o) => o.label),
            '開き直し',
          )
          .toEqual(['(Blank)']);
        await t.cancel();
        await t.settle(1200);
        await page.reload();
        await t.values(vals);
        expect.soft(await t.ids(), '再読込後').toEqual(want);
      });
    }
    test('A16 ほかの列の絞り込みと重ねる', async () => {
      await t.open();
      await t.mode('values');
      await t.toggle(await at(t, first), false);
      await t.ok();
      const left = keep((l) => l !== first);
      const want = left.filter((i) => i % 2 === 0);
      await t.open('w');
      expect
        .soft(
          (await t.options()).map((o) => o.label),
          '候補は残っている行の値だけ',
        )
        .toEqual([...new Set(left.map((i) => `w${i % 2}`))].sort());
      const w1 = (await t.options()).findIndex((o) => o.label === 'w1');
      if (w1 < 0 || !want.length) return;
      await t.toggle(w1, false);
      await t.ok();
      expect.soft(await t.ids()).toEqual(want);
      expect.soft((await t.marks()).sort()).toEqual(['v', 'w']);
    });
    test('A17 setFilters（README の書き方）', async () => {
      const v = vals.find((x) => !blank(x));
      await t.call((x, y) => x.setFilters({ v: [y] }), v);
      expect.soft(await t.ids()).toEqual(keep((l) => l === label(v)));
      expect.soft(await t.marks()).toEqual(['v']);
    });
    test('A18 並べ替えは小さい順・空は最後・逆順でも空は最後', async () => {
      const n = (x) => typeof x === 'number' || (typeof x === 'string' && /^-?\d+(\.\d+)?$/.test(x));
      const some = all.filter((i) => !blank(vals[i]));
      test.skip(!(some.every((i) => n(vals[i])) || some.every((i) => typeof vals[i] === 'string')), '型が混ざる列の順は別に決める');
      const num = some.every((i) => n(vals[i]));
      const val = (i) => (num ? Number(vals[i]) : vals[i]);
      const empties = all.filter((i) => blank(vals[i]));
      const check = (ids, dir) => {
        const m = ids.length - empties.length;
        expect.soft(ids.slice(m).sort(), '空の行が最後').toEqual(empties);
        if (num) {
          const s = ids
            .slice(0, m)
            .filter((i) => !blank(vals[i]))
            .map(val);
          expect.soft(s, '数の順').toEqual([...s].sort((a, b) => dir * (a - b)));
        }
      };
      await t.sort('v');
      check(await t.ids(), 1);
      await t.sort('v');
      check(await t.ids(), -1);
      await t.sort('v');
      expect.soft(await t.ids(), '3回目で元の順').toEqual(all);
    });
  });
}
