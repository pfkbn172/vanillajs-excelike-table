// U. 使い勝手 — Excel・Google スプレッドシートを使い慣れた人が、そのまま使えるか。期待値は両者の動き（違う時は Excel）。
import { test, expect, S, seq } from './driver.js';
const mk = (t, more = '') =>
  t.mount(
    (m) => ({
      data: Array.from({ length: 60 }, (_, i) => ({
        id: i,
        w: ['東京', '大阪', '京都'][i % 3],
        n: (i * 7) % 60,
        d: `2026-0${(i % 5) + 1}-10`,
        m: `とても長い説明の文章が入っている列です。その${i}`,
      })),
      ...(0, eval)(`({${m}})`),
    }),
    more,
  );
const widths = (page) => page.$$eval('#table th', (e) => e.map((x) => Math.round(x.getBoundingClientRect().width)));
const edge = async (page, k) => {
  const b = await page.locator(`#table .excelike-resize[data-resize=${k}]`).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
const drag = async (page, k, dx, { up = true } = {}) => {
  const [x, y] = await edge(page, k);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y, { steps: 3 });
  await page.mouse.move(x + dx, y, { steps: 3 });
  if (up) {
    await page.mouse.up();
    await page.waitForTimeout(50);
  }
};
const without = (a, i) => a.filter((_, j) => j !== i);
test.describe('U 列の幅', () => {
  for (const dx of [120, -60])
    for (const [at, i, k] of [
      ['左端', 0, 'id'],
      ['途中', 2, 'n'],
      ['右端', 4, 'm'],
    ])
      test(`U01 ${at}の列を ${dx}px 動かす → その列だけ変わり、ほかの列は動かしている間も変わらない`, async ({ open }) => {
        const { page, table: t } = await open({ viewport: { width: 900, height: 700 } });
        await page.addStyleTag({ content: '#table{width:684px}' }); // 窓の外の動きは、道具（Firefox）が正しく伝えない
        await mk(t);
        await page.evaluate((r) => {
          const s = document.querySelector('#table .excelike-scroll');
          if (r) s.scrollLeft = 9999;
        }, i === 4);
        const a = await widths(page);
        await drag(page, k, dx, { up: false });
        const b = await widths(page);
        expect.soft(without(b, i), '動かしている間のほかの列').toEqual(without(a, i));
        expect.soft(b[i], '動かしている間のこの列').toBe(a[i] + dx);
        await page.mouse.up();
        await t.settle(50);
        const c = await widths(page);
        expect.soft(without(c, i), '離したあとのほかの列').toEqual(without(a, i));
        expect.soft(c[i], '離したあとのこの列').toBe(a[i] + dx);
      });
  test('U02 動かしている途中で Esc → 元の幅に戻る', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    const a = await widths(page);
    await drag(page, 'w', 80, { up: false });
    await page.keyboard.press('Escape');
    await t.settle(50);
    await page.mouse.up();
    await t.settle(50);
    expect(await widths(page)).toEqual(a);
  });
  test('U02 ボタンを離した合図が届かなくても、幅の変更が続いたままにならない', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    const before = await widths(page);
    await page.evaluate(() => addEventListener('pointerdown', (e) => { window.dragId = e.pointerId; }));
    await drag(page, 'w', 40, { up: false });
    await page.evaluate(() => {
      for (const clientX of [600, 700]) dispatchEvent(new PointerEvent('pointermove', { clientX, pointerId: window.dragId, buttons: 0 }));
    });
    expect((await widths(page))[1]).toBe(before[1] + 40);
    await page.mouse.up();
  });
  test('U03 境目をダブルクリック → その列だけ、いちばん長い中身と見出しが切れない幅になる', async ({ open }) => {
    const { page, table: t } = await open({ viewport: { width: 1200, height: 800 } });
    await mk(t);
    const a = await widths(page);
    const [x, y] = await edge(page, 'm');
    await page.mouse.dblclick(x, y);
    await t.settle(150);
    const b = await widths(page);
    expect.soft(without(b, 4), 'ほかの列').toEqual(without(a, 4));
    expect.soft(await page.$$eval('#table td[data-column=m]', (e) => e.every((c) => c.scrollWidth <= c.clientWidth)), '中身が切れない').toBe(true);
    expect.soft(b[4]).toBeGreaterThan(a[4]);
  });
  test('U04 短い列はダブルクリックで縮む', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    const [x, y] = await edge(page, 'id');
    await page.mouse.dblclick(x, y);
    await t.settle(150);
    expect((await widths(page))[0]).toBeLessThan(130);
  });
  test('U04 箱を描く列・見出しだけが長い列・折り返す表も、中身にぴったり合う', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(
      t,
      `wrapText:true,columns:[{key:'w',width:300,render:(v)=>{const e=document.createElement('div');e.style.display='flex';e.innerHTML='<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+v+'</span>';return e}},
        {key:'m',width:60,render:(v)=>'<div style="overflow:hidden;text-overflow:ellipsis">'+v+'</div>'},{key:'n',width:50,title:'とても長い見出しの列',align:'left'}]`,
    );
    for (const [i, k] of ['w', 'm', 'n'].entries()) {
      const [x, y] = await edge(page, k);
      await page.mouse.dblclick(x, y);
      await t.settle(100);
      const room = await page.evaluate((n) => {
        const spare = (box, inner) => {
          const range = document.createRange();
          range.selectNodeContents(inner);
          return box.getBoundingClientRect().right - range.getBoundingClientRect().right;
        };
        const cut = (e) => e.scrollWidth > e.clientWidth;
        const cells = [...document.querySelectorAll(`#table tbody td:nth-child(${n + 1})`)];
        const title = document.querySelectorAll('#table .excelike-title')[n];
        const leaf = (e) => (e.firstElementChild ? leaf(e.firstElementChild) : e);
        return { spare: Math.min(spare(title.closest('th'), title), ...cells.map((c) => spare(c, leaf(c)))), cut: cut(title) || cells.some((c) => cut(leaf(c))) };
      }, i);
      expect.soft(room.cut, `${k} が切れている`).toBe(false);
      expect.soft(room.spare, `${k} の余り`).toBeLessThan(k === 'n' ? 40 : 60);
    }
  });
  test('U05 固定した列の幅を変えても、ほかの列の幅と位置のずれなし', async ({ open }) => {
    const { page, table: t } = await open({ viewport: { width: 700, height: 700 } });
    await mk(t, "columns:[{key:'id',pinned:true},{key:'w',pinned:true},'n','d','m']");
    const a = await widths(page);
    await drag(page, 'id', -50);
    expect.soft(await widths(page)).toEqual([a[0] - 50, ...a.slice(1)]);
    await page.$eval('#table .excelike-scroll', (e) => {
      e.scrollLeft = 200;
    });
    await t.settle(50);
    const p = await page.$$eval('#table tbody tr:first-child td', (e) => e.slice(0, 2).map((x) => Math.round(x.getBoundingClientRect().left)));
    expect.soft(p[1] - p[0], '固定した2列目の位置').toBe(a[0] - 50);
  });
  test('U06 幅を変えている間、文字が選ばれない・並べ替わらない', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await drag(page, 'w', 90);
    expect.soft(await page.evaluate(() => String(getSelection()))).toBe('');
    expect.soft((await t.ids())[0]).toBe(0);
  });
  test('U07 続けて2回ドラッグ（間をあけない）→ 2回分そのまま動く', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    const a = (await widths(page))[1];
    await drag(page, 'w', 40);
    await drag(page, 'w', 40);
    await t.settle(100);
    expect((await widths(page))[1]).toBe(a + 80);
  });
  test('U08 いちばん狭い幅で止まり、見出しも戻す手がかりも残る', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await drag(page, 'w', -600);
    const w = (await widths(page))[1];
    expect.soft(w).toBeGreaterThanOrEqual(40);
    expect.soft(w).toBeLessThanOrEqual(60);
  });
});
test.describe('U 見た目の習慣', () => {
  test('U10 数は右寄せ・文字は左寄せ', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    const f = (k) => page.$eval(`#table td[data-column=${k}]`, (e) => getComputedStyle(e).textAlign);
    expect.soft(await f('n'), '数').toMatch(/right|end/);
    expect.soft(await f('w'), '文字').toMatch(/left|start/);
  });
  test('U11 縦に送っても見出しが残り、横に送っても見出しと中身がそろう', async ({ open }) => {
    const { page, table: t } = await open({ viewport: { width: 500, height: 600 }, body: '<div id="table" style="height:300px"></div>' });
    await mk(t, 'pagination:false');
    await page.$eval('#table .excelike-scroll', (e) => {
      e.scrollTop = 400;
      e.scrollLeft = 120;
    });
    await t.settle(50);
    const r = await page.evaluate(() => {
      const s = document.querySelector('#table .excelike-scroll').getBoundingClientRect();
      const h = document.querySelector('#table th').getBoundingClientRect();
      return [
        Math.round(h.top - s.top),
        [...document.querySelectorAll('#table th')].map((x, i) =>
          Math.round(x.getBoundingClientRect().left - document.querySelectorAll('#table tbody tr:first-child td')[i].getBoundingClientRect().left),
        ),
      ];
    });
    expect(Math.abs(r[0])).toBeLessThan(3);
    expect(r[1]).toEqual(seq(5, () => 0));
  });
  test('U12 セルの文字をなぞって選べる（コピーできる）', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await page
      .locator('#table td[data-column=w]')
      .first()
      .dblclick({ position: { x: 16, y: 18 } });
    expect(await page.evaluate(() => String(getSelection()).trim())).toBe('東京');
  });
  test('U13 絞り込みの結果が、全体の何件中か分かる', async ({ open }) => {
    const { table: t } = await open();
    await mk(t, "locale:'ja'");
    await t.call((x) => x.setFilters({ w: ['東京'] }));
    expect(await t.text(S.pager)).toMatch(/20.*60|60.*20/);
  });
});
test.describe('U 絞り込みの習慣', () => {
  test('U20 どの列を開いても、最初は値の一覧（Excel と同じ）', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    for (const k of ['w', 'n', 'd']) {
      await t.open(k);
      expect.soft(await page.locator(`${S.pop} ${S.option}:visible`).count(), k).toBeGreaterThan(1);
      await t.cancel();
    }
  });
  test('U21 小窓の中に「昇順」「降順」がある', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t, "locale:'ja'");
    await t.open('w');
    const x = await page.locator(S.pop).innerText();
    expect.soft(x).toMatch(/昇順/);
    expect.soft(x).toMatch(/降順/);
  });
  test('U22 検索して Enter → 当たった値だけに絞られ、小窓が閉じる', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.open('w');
    await page.locator(`${S.search}:visible`).fill('大阪');
    await page.keyboard.press('Enter');
    await t.settle(100);
    expect.soft(await page.locator(S.pop).count()).toBe(0);
    expect.soft(new Set(await t.col('w'))).toEqual(new Set(['大阪']));
  });
  test('U23 変換を確定する Enter では、確定しない', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.open('w');
    const s = page.locator(`${S.search}:visible`);
    await s.fill('大阪');
    await s.dispatchEvent('keydown', { key: 'Enter', isComposing: true, keyCode: 229 });
    await t.settle();
    expect(await page.locator(S.pop).count()).toBe(1);
  });
  test('U24 開いたらすぐ検索の文字を打てる', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.open('w');
    await t.settle(100);
    await page.keyboard.type('京都');
    expect(await page.locator(`${S.search}:visible`).inputValue()).toBe('京都');
  });
  test('U25 候補は小さい順・空白は最後', async ({ open }) => {
    const { table: t } = await open();
    await t.values([10, null, 9, 100, 1]);
    await t.open();
    await t.mode('values');
    expect((await t.options()).map((o) => o.label)).toEqual(['1', '9', '10', '100', '(Blank)']);
  });
  test('U26 ほかの列で絞ると、候補は残っている行の値だけ', async ({ open }) => {
    const { table: t } = await open();
    await mk(t);
    await t.call((x) => x.setFilters({ id: [0, 1] }));
    await t.open('w');
    expect((await t.options()).map((o) => o.label).sort()).toEqual(['大阪', '東京'].sort());
  });
  test('U27 「5〜10」で絞ると、空白の行は出ない', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values([1, 5, null, 10, 20]);
    await t.open();
    await t.mode('range');
    await page.fill(S.min, '5');
    await page.fill(S.max, '10');
    await t.ok();
    expect(await t.ids()).toEqual([1, 3]);
  });
  test('U28 全角の数字・桁区切りを打っても通じる', async ({ open }) => {
    const { page, table: t } = await open();
    await t.values([500, 1000, 5000]);
    await t.open();
    await t.mode('range');
    await page.locator(S.min).fill('');
    await page.locator(S.min).pressSequentially('１,０００');
    await t.ok();
    expect(await t.ids()).toEqual([1, 2]);
  });
  test('U29 絞り込み中の列は、色だけでなく形や言葉でも分かる', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t, "locale:'ja'");
    const f = () => page.$eval('#table .excelike-filter[data-column=w]', (e) => [e.innerHTML, e.getAttribute('aria-label'), e.title].join());
    const a = await f();
    await t.call((x) => x.setFilters({ w: ['東京'] }));
    expect(await f()).not.toBe(a);
  });
});
test.describe('U 並べ替え・ページ', () => {
  test('U30 並べ替えたら、いちばん上（1ページ目）から見える', async ({ open }) => {
    const { table: t } = await open();
    await mk(t);
    await t.call((x) => x.setState({ page: 4 }));
    await t.sort('n');
    expect((await t.col('n'))[0]).toBe('0');
  });
  test('U31 並べ替えても・ページをめくっても、横に送った位置はそのまま', async ({ open }) => {
    const { page, table: t } = await open({ viewport: { width: 500, height: 700 } });
    await mk(t);
    const at = (v) =>
      page.$eval(
        '#table .excelike-scroll',
        (e, x) => {
          if (x !== null) e.scrollLeft = x;
          return e.scrollLeft;
        },
        v,
      );
    await at(90);
    await t.sort('w');
    expect.soft(await at(null), '並べ替え').toBe(90);
    await page.locator('#table [data-page]').last().click();
    await t.settle();
    expect.soft(await at(null), 'ページ').toBe(90);
  });
  test('U32 最後のページへ一度で行ける', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    let ok = false;
    for (const b of await page.locator('#table .excelike-foot button').all()) {
      if (await b.isEnabled()) {
        await b.click();
        await t.settle(20);
        if ((await t.ids()).includes(59)) {
          ok = true;
          break;
        }
        await t.call((x) => x.setState({ page: 1 }));
        await t.settle(20);
      }
    }
    expect(ok).toBe(true);
  });
  test('U33 見出しの文字のどこを押しても並べ替わる', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await page.locator('#table .excelike-title').nth(2).click();
    await t.settle();
    expect((await t.col('n'))[0]).toBe('0');
  });
});
test.describe('U 設定・言葉', () => {
  test('U40 ⚙️の言葉に、専門用語（LocalStorage・パディングなど）が無い', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t, "locale:'ja'");
    await page.click(S.menu);
    await t.settle();
    expect(await page.locator(S.menuBox).innerText()).not.toMatch(/LocalStorage|ストレージ|パディング|余白|クリア/i);
  });
  test('U41 条件付き書式は、列と条件と値だけで作れる（名前や「データの種類」を聞かれない）', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t);
    await t.menu('rules');
    await page.click('[data-dialog=rules] [data-role=add]');
    await page.selectOption('[data-dialog=rule] [data-role=column]', 'n');
    await page.selectOption('[data-dialog=rule] [data-role=operator]', 'greater');
    await page.fill('[data-dialog=rule] [data-role=value]', '30');
    await page.fill('[data-dialog=rule] [data-role=background]', '#ff0000');
    await page.click('[data-dialog=rule] .is-primary');
    await t.settle(300);
    const red = await page.$$eval('#table td[data-column=n]', (e) =>
      e.map((x) => [Number(x.textContent) > 30, getComputedStyle(x).backgroundColor === 'rgb(255, 0, 0)']),
    );
    expect(red.every(([a, b]) => a === b)).toBe(true);
  });
  for (const [name, o, sel] of [
    ['並べ替え', 'sortable:false', 'button.excelike-sort'],
    ['絞り込み', 'filterable:false', '.excelike-filter'],
    ['列の幅', 'resizable:false', '.excelike-resize'],
    ['⚙️', 'menu:false', '.excelike-menu-btn'],
    ['ページ送り', 'pagination:false', '[data-page]'],
  ])
    test(`U42 ${name}を外す指定（${o}）`, async ({ open }) => {
      const { page, table: t } = await open();
      await mk(t, o);
      expect.soft(await page.locator(`#table ${sel}:visible`).count()).toBe(0);
      expect.soft(await t.rows()).toBeGreaterThan(9);
    });
  test('U43 ⚙️に出す項目を選べる', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t, "menu:['columns','csv']");
    await page.click(S.menu);
    await t.settle();
    expect(await page.locator(`${S.menuBox} [data-action]:visible`).count()).toBe(2);
  });
  test('U44 全部外すと、ただの表になる（余計な帯や隙間が無い）', async ({ open }) => {
    const { page, table: t } = await open();
    await mk(t, 'sortable:false,filterable:false,resizable:false,menu:false,pagination:false');
    expect.soft(await page.locator('#table button:visible').count()).toBe(0);
    expect
      .soft(
        await page.evaluate(() =>
          Math.round(
            document.querySelector('#table table').getBoundingClientRect().top - document.querySelector('#table').getBoundingClientRect().top,
          ),
        ),
      )
      .toBeLessThan(3);
  });
});
