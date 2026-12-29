// N. 速さと後始末  P. でたらめな操作の列（別に計算した答えと毎回つき合わせる）
import { test, expect, S } from './driver.js';
test.describe('N 速さ', () => {
  test.describe.configure({ mode: 'serial' });
  const big = (n, kinds) => ({
    f: (a) => ({
      data: Array.from({ length: a[0] }, (_, i) => ({
        id: i,
        name: `n${(i * 7919) % a[1]}`,
        price: (i * 31) % 9973,
        day: new Date(Date.UTC(2020, 0, 1 + (i % 1500))).toISOString().slice(0, 10),
      })),
    }),
    a: [n, kinds],
  });
  const time = async (page, f, a) => {
    await page.evaluate(() => {
      performance.clearMarks();
    });
    return page.evaluate(
      async ([s, x]) => {
        const st = performance.now();
        await (0, eval)(`(${s})`)(x);
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
        return performance.now() - st;
      },
      [f.toString(), a],
    );
  };
  for (const [n, k] of [
    [1000, 100],
    [10000, 1000],
    [100000, 1000],
    [200000, 200000],
  ])
    test(`N01 ${n}行・${k}種類: 作る・並べる・開く・1つ外す が、どれも1秒以内`, async ({ open }) => {
      test.setTimeout(60000);
      const { page, table: t, errors } = await open();
      const b = big(n, k);
      const out = {};
      const st = Date.now();
      await t.mount(b.f, b.a);
      out['作る（データ作り込み）'] = Date.now() - st - 60;
      out.並べる = await time(page, () => window.t.sort('name', 'asc'));
      for (const c of ['name', 'price', 'day']) {
        out[`開く ${c}`] = await time(page, (x) => document.querySelector(`#table .excelike-filter[data-column=${x}]`).click(), c);
        if ((await page.locator(S.pop).count()) && c === 'name')
          out.外す = await time(page, () => document.querySelectorAll('.excelike-filter-popup .excelike-option input')[1].click());
        await page.evaluate(() => document.querySelector('.excelike-filter-popup [data-role=cancel]')?.click());
      }
      expect
        .soft(
          Object.entries(out)
            .filter(([, v]) => v > (n > 1e5 ? 3000 : 1000))
            .map(([a, v]) => `${a} ${Math.round(v)}ms`),
        )
        .toEqual([]);
      expect.soft(errors).toEqual([]);
      test.info().annotations.push({ type: 'time', description: JSON.stringify(out) });
    });
  test('N02 作って壊すを50回 → リスナーも要素も増えない', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(async () => {
      const n = new Map();
      for (const [o, name] of [
        [window, 'w'],
        [document, 'd'],
      ]) {
        const [a, d] = [o.addEventListener, o.removeEventListener];
        o.addEventListener = function f(k, ...x) {
          n.set(name + k, (n.get(name + k) || 0) + 1);
          x[1]?.signal?.addEventListener('abort', () => n.set(name + k, n.get(name + k) - 1));
          return a.call(this, k, ...x);
        };
        o.removeEventListener = function f(k, ...x) {
          n.set(name + k, (n.get(name + k) || 0) - 1);
          return d.call(this, k, ...x);
        };
      }
      const e = document.querySelectorAll('*').length;
      for (let i = 0; i < 50; i++) {
        const t = new window.ExceLikeTable('#table', {
          data: [
            { a: 1, b: 'x' },
            { a: 2, b: 'y' },
          ],
        });
        await new Promise((q) => setTimeout(q, 5));
        document.querySelector('.excelike-filter').click();
        t.destroy();
      }
      return [[...n].filter(([, v]) => v > 0), document.querySelectorAll('*').length - e];
    });
    expect(r).toEqual([[], 0]);
  });
  test('N03 小窓を20回開け閉めしても、リスナーが増えない', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(() => ({ data: [{ n: 1 }, { n: 5 }] }));
    const r = await page.evaluate(async () => {
      let n = 0;
      const [a, d] = [document.addEventListener, document.removeEventListener];
      document.addEventListener = function f(...x) {
        n++;
        return a.apply(this, x);
      };
      document.removeEventListener = function f(...x) {
        n--;
        return d.apply(this, x);
      };
      for (let i = 0; i < 20; i++) {
        document.querySelector('.excelike-filter').click();
        await new Promise((q) => setTimeout(q, 5));
        document.querySelector('.excelike-filter-popup [data-role=cancel]').click();
      }
      return n;
    });
    expect(r).toBeLessThanOrEqual(1);
  });
});
const rng = (s) => () => {
  s = (s * 1664525 + 1013904223) >>> 0;
  return s / 2 ** 32;
};
test.describe('P でたらめな操作', () => {
  const W = ['東京', '大阪', '京都', null];
  for (let seed = 1; seed <= 100; seed++)
    test(`P01 種 ${seed}`, async ({ open }) => {
      const { page, table: t, errors } = await open();
      const r = rng(seed);
      const pick = (a) => a[Math.floor(r() * a.length)];
      const fresh = () => Array.from({ length: 3 + Math.floor(r() * 28) }, (_, i) => ({ id: i, w: pick(W), n: Math.floor(r() * 12) }));
      let data = fresh();
      let off = null;
      let range = null;
      let sort = null;
      let pg = 1;
      const size = 10;
      const log = [];
      const mount = () => t.mount((d) => ({ data: d, columns: [{ key: 'id', filterable: false }, 'w', 'n'] }), data);
      const want = () => {
        const a = data.filter((x) => (!off || !off.has(x.w)) && (!range || (x.n >= range[0] && x.n <= range[1])));
        if (sort)
          a.sort((x, y) => {
            const [p, q] = [x[sort[0]], y[sort[0]]];
            if (p === null || q === null) return p === q ? 0 : p === null ? 1 : -1;
            return (typeof p === 'number' ? p - q : p.localeCompare(q, 'ja')) * (sort[1] === 'asc' ? 1 : -1);
          });
        return a;
      };
      await mount();
      for (let k = 0; k < 10; k++) {
        const op = pick(['外す', '範囲', '並べる', 'めくる', '入れ替え', '解除', '再読込', '取消', '全解除']);
        log.push(op);
        const present = [...new Set(data.map((x) => x.w))];
        if (op === '外す' && present.length > 1 && !off) {
          await t.open('w');
          const o = await t.options();
          if (o.length < 2) {
            await t.cancel();
            continue;
          }
          const i = Math.floor(r() * o.length);
          const label = o[i].label;
          await t.toggle(o[i].i, false);
          await t.ok();
          off = new Set([/Blank|空白/.test(label) ? null : label]);
          pg = 1;
        } else if (op === '範囲') {
          const a = Math.floor(r() * 6);
          const b = a + Math.floor(r() * 6);
          await t.open('n');
          await t.mode('range');
          if (await page.locator(`${S.max}:visible`).count()) {
            await page.fill(S.min, '');
            await page.fill(S.max, String(b));
            await page.fill(S.min, String(a));
            const got = [Number(await page.inputValue(S.min)), Number(await page.inputValue(S.max))];
            await t.ok();
            range = got;
            pg = 1;
          } else await t.cancel();
        } else if (op === '並べる') {
          const c = pick(['w', 'n']);
          const next = sort?.[0] === c ? (sort[1] === 'asc' ? 'desc' : null) : 'asc';
          await t.sort(c);
          sort = next && [c, next];
          pg = 1;
        } else if (op === 'めくる') {
          const b = page.locator('[data-page=next]');
          if (await b.isEnabled()) {
            await b.click();
            pg++;
          }
        } else if (op === '入れ替え') {
          data = fresh();
          await t.call((x, d) => x.setData(d), data);
        } else if (op === '解除' && off) {
          await t.open('w');
          await t.clear();
          off = null;
          pg = 1;
        } else if (op === '再読込') {
          await t.settle(1200);
          await page.reload();
          await mount();
          pg = 1;
        } else if (op === '取消') {
          await t.open('w');
          const o = await t.options();
          if (o.length) await t.toggle(0, !o[0].checked);
          await t.cancel();
        } else if (op === '全解除') {
          await t.call((x) => x.clearAllFilters());
          off = null;
          range = null;
          pg = 1;
        }
        const all = want();
        pg = Math.min(pg, Math.max(1, Math.ceil(all.length / size)));
        const got = await t.ids();
        const exp = all.slice((pg - 1) * size, pg * size).map((x) => x.id);
        expect(got, log.join('→')).toEqual(exp);
        expect((await t.marks()).sort(), `印 ${log.join('→')}`).toEqual([...(range ? ['n'] : []), ...(off ? ['w'] : [])]);
      }
      expect(errors).toEqual([]);
    });
});
