// S. 機能の掛け合わせ — 20の操作を「順番つきの全ペア」と「使い方の違い」に掛け、毎回、画面の全項目を別に計算した答えと照合する。
import { test, expect, S, Table } from './driver.js';
const W = ['東京', '大阪', '京都', null];
const mkData = (n, k = 1) =>
  Array.from({ length: n }, (_, i) => ({ id: i, w: W[(i * k) % 4], n: (i * 7 * k) % 40, d: `2026-0${(i % 5) + 1}-1${i % 9}`, m: `メモ${i}` }));
const PX = { medium: '14px', large: '18px' };
const PAD = { standard: '8px 6px', wide: '12px 8px' };
const HEAD = { classic: 'rgb(250, 250, 250)', ocean: 'rgb(9, 88, 217)' };
const fresh = () => ({
  data: mkData(37),
  off: null,
  range: null,
  from: null,
  sort: null,
  page: 1,
  size: 10,
  hidden: [],
  pins: [],
  widths: {},
  cf: false,
  theme: 'classic',
  font: 'medium',
  pad: 'standard',
  lang: 'en',
});
const dialog = async (p, f, end = '[data-dialog=columns] .is-primary') => {
  await p.locator('#table .excelike-menu-btn').click();
  await p.locator('#table [data-action=columns]').click();
  await f(p);
  await p.click(end);
};
export const OPS = {
  文字で絞る: async (p, t, m) => {
    if (!m.data.length) return;
    await t.open('w');
    const o = (await t.options()).find((x) => x.label === '大阪');
    const all = await t.options();
    if (!o || all.every((x) => x.label === '大阪' || !x.checked)) {
      await t.cancel();
      return;
    }
    await t.toggle(o.i, false);
    await t.ok();
    m.off = '大阪';
    m.page = 1;
  },
  数の範囲で絞る: async (p, t, m) => {
    if (!m.data.length) return;
    await t.open('n');
    await t.mode('range');
    await p.fill(S.max, '20');
    await t.settle();
    await t.ok();
    m.range = [0, 20];
    m.page = 1;
  },
  日付の範囲で絞る: async (p, t, m) => {
    if (!m.data.length) return;
    await t.open('d');
    await t.mode('range');
    await p.fill(S.from, '2026-03-01');
    await t.settle();
    await t.ok();
    m.from = '2026-03-01';
    m.page = 1;
  },
  昇順に並べる: async (p, t, m) => {
    await t.call((x) => x.sort('n', null));
    await t.sort('n');
    m.sort = ['n', 1];
    m.page = 1;
  },
  別の列を降順に並べる: async (p, t, m) => {
    await t.call((x) => x.sort('d', null));
    await t.sort('d', 2);
    m.sort = ['d', -1];
    m.page = 1;
  },
  次のページ: async (p, t, m) => {
    const b = p.locator('#table [data-page=next]');
    if ((await b.count()) && (await b.isEnabled())) {
      await b.click();
      m.page++;
    }
  },
  件数を20に: async (p, t, m) => {
    if (await p.locator('#table .excelike-page-size').count()) {
      await p.locator('#table .excelike-page-size').selectOption('20');
      m.size = 20;
      m.page = 1;
    }
  },
  列を隠す: async (p, t, m) => {
    await dialog(p, (q) => q.uncheck('[data-show=m]'));
    m.hidden = ['m'];
  },
  列を固定する: async (p, t, m) => {
    await dialog(p, (q) => q.check('[data-pin=n]'));
    m.pins = [...new Set([...m.pins, 'n'])];
  },
  列の幅を変える: async (p, t, m) => {
    const w = await p.$eval('#table th[data-column=w]', (e) => e.offsetWidth);
    const b = await p.locator('#table .excelike-resize[data-resize=w]').boundingBox();
    await p.mouse.move(b.x + b.width / 2, b.y + 8);
    await p.mouse.down();
    await p.mouse.move(b.x + b.width / 2 + 40, b.y + 8, { steps: 3 });
    await p.mouse.up();
    await t.settle(330);
    /* 続けて動かすとダブルクリック（自動の幅）になる */ m.widths = { w: w + 40 };
  },
  書式を付ける: async (p, t, m) => {
    await t.call((x) => x.setRules([{ column: 'n', operator: 'greater', value: '15', format: { backgroundColor: '#ff0000' } }]));
    await t.settle(120);
    m.cf = true;
  },
  テーマを変える: async (p, t, m) => {
    await t.menu('theme', 'ocean');
    m.theme = 'ocean';
  },
  文字を大きく: async (p, t, m) => {
    await t.menu('fontSize', 'large');
    m.font = 'large';
  },
  余白を広く: async (p, t, m) => {
    await t.menu('cellPadding', 'wide');
    m.pad = 'wide';
  },
  日本語にする: async (p, t, m) => {
    await t.menu('language', 'ja');
    m.lang = 'ja';
  },
  データを減らす: async (p, t, m) => {
    m.data = mkData(6, 3);
    await t.call((x, d) => x.setData(d), m.data);
  },
  データを空に: async (p, t, m) => {
    m.data = [];
    await t.call((x, d) => x.setData(d), []);
  },
  全部の絞り込みを消す: async (p, t, m) => {
    if (!m.off && !m.range && !m.from) {
      await p.click('#table .excelike-menu-btn');
      expect.soft(await p.isDisabled('#table [data-action=clearFilters]'), '絞っていない時は押せない').toBe(true);
      await p.keyboard.press('Escape');
      return; // 何も押していないので、いまのページのまま
    }
    await t.menu('clearFilters');
    m.off = null;
    m.range = null;
    m.from = null;
    m.page = 1;
  },
  小窓を開いて取消: async (p, t) => {
    await t.open('w');
    const o = await t.options();
    if (o.length) await t.toggle(0, !o[0].checked);
    await t.cancel();
  },
  設定を開いて閉じる: async (p) => {
    await dialog(p, (q) => q.uncheck('[data-show=d]'), '[data-dialog=columns] .excelike-dialog-foot .excelike-btn:not(.is-primary)');
  },
};
const COLS = ['id', 'w', 'n', 'd', 'm'];
export const want = (m, paged = true) => {
  let r = m.data.filter((x) => (!m.off || x.w !== m.off) && (!m.range || (x.n >= m.range[0] && x.n <= m.range[1])) && (!m.from || x.d >= m.from));
  if (m.sort) {
    const [k, s] = m.sort;
    r = [...r].sort((a, b) => (a[k] < b[k] ? -s : a[k] > b[k] ? s : 0));
  }
  const all = r;
  const pages = Math.max(1, Math.ceil(r.length / m.size));
  m.page = Math.min(m.page, pages);
  const a = (m.page - 1) * m.size;
  if (paged) r = r.slice(a, a + m.size);
  const vis = COLS.filter((c) => !m.hidden.includes(c));
  const cols = [...vis.filter((c) => m.pins.includes(c)), ...vis.filter((c) => !m.pins.includes(c))];
  const [x, y] = [all.length ? a + 1 : 0, Math.min(a + m.size, all.length)];
  return {
    行: r.map((q) => q.id),
    列: cols,
    固定: cols.filter((c) => m.pins.includes(c)),
    幅: cols.map((c) => m.widths[c] ?? 150),
    絞り込みの印: [m.off && 'w', m.range && 'n', m.from && 'd'].filter(Boolean).sort(),
    並びの印: m.sort ? [`${m.sort[0]}${m.sort[1] > 0 ? '▲' : '▼'}`] : [],
    ...(paged
      ? {
          件数の表示:
            (m.lang === 'ja' ? `${all.length}件中${x}-${y}件` : `${x}-${y} of ${all.length}`) +
            (all.length === m.data.length ? '' : m.lang === 'ja' ? `（全${m.data.length}件）` : ` (filtered from ${m.data.length})`),
          ページ: `${m.page} / ${pages}`,
        }
      : {}),
    書式: m.cf ? r.filter((q) => q.n > 15).map((q) => q.id) : [],
    文字: r.length ? PX[m.font] : '',
    余白: r.length ? PAD[m.pad] : '',
    見出しの色: [HEAD[m.theme]],
    CSVの行: all.map((q) => q.id),
    CSVの列: cols,
  };
};
export const see = (page, paged = true) =>
  page.evaluate(
    ([paged]) => {
      const r = document.querySelector('#table');
      const q = (s) => [...r.querySelectorAll(s)];
      const key = (h) => h.dataset.column;
      const td = q('td')[0];
      const csv = window.t
        .exportCSV({ download: false })
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .filter(Boolean)
        .map((l) => l.split(','));
      const idc = csv[0]?.map((x) => x.replace(/"/g, '')).indexOf('id');
      return {
        行: q('tbody tr')
          .filter((x) => x.querySelector('td[data-column=id]'))
          .map((x) => Number(x.querySelector('td[data-column=id]').textContent)),
        列: q('th').map(key),
        固定: q('th.is-pinned').map(key),
        幅: q('th').map((x) => x.offsetWidth),
        絞り込みの印: q('.excelike-filter.is-active')
          .map((x) => x.dataset.column)
          .sort(),
        並びの印: q('th[aria-sort]').map((x) => x.dataset.column + (x.getAttribute('aria-sort') === 'ascending' ? '▲' : '▼')),
        ...(paged
          ? {
              件数の表示: r.querySelector('.excelike-info')?.textContent.trim(),
              ページ: r.querySelector('.excelike-page')?.textContent.replace(/^\D+/, '').trim(),
            }
          : {}),
        書式: q('td[data-column=n]')
          .filter((x) => getComputedStyle(x).backgroundColor === 'rgb(255, 0, 0)')
          .map((x) => Number(x.parentElement.querySelector('[data-column=id]').textContent)),
        文字: td ? getComputedStyle(td).fontSize : '',
        余白: td ? getComputedStyle(td).padding : '',
        見出しの色: [...new Set(q('th').map((x) => getComputedStyle(x).backgroundColor))],
        CSVの行: csv.slice(1).map((l) => Number(l[idc].replace(/"/g, ''))),
        CSVの列: csv[0]?.map((x) => x.replace(/"/g, '')),
      };
    },
    [paged],
  );
const start = (page, m, extra = '') =>
  page.evaluate(
    async ([d, x]) => {
      window.t = new window.ExceLikeTable('#table', { data: d, columns: ['id', 'w', 'n', 'd', 'm'], fillWidth: false, ...(0, eval)(`({${x}})`) });
      await new Promise((r) => setTimeout(r, 90));
    },
    [m.data, extra],
  );
const diff = (a, b) =>
  Object.keys(b)
    .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((k) => ({ 項目: k, 実際: JSON.stringify(a[k])?.slice(0, 90), 正しい: JSON.stringify(b[k]).slice(0, 90) }));
const report = (step, d) => {
  test.info().annotations.push({ type: 'combo', description: JSON.stringify({ step, d }) });
  expect.soft(d.map((x) => `${step}｜${x.項目} 実際${x.実際} 正しい${x.正しい}`)).toEqual([]);
};
const run = async (open, ops, { extra = '', body, paged = true, reload = true, init } = {}) => {
  const { page, table: t, errors } = await open(body ? { body } : {});
  const m = fresh();
  init?.(m);
  await start(page, m, extra);
  for (const o of ops) {
    try {
      await OPS[o](page, t, m);
    } catch (e) {
      report(`${o}が最後まで進まない`, [{ 項目: '操作', 実際: e.message.split('\n')[0].slice(0, 80), 正しい: '進む' }]);
      return;
    }
    await t.settle(m.cf ? 160 : 20); /* 書式は約0.1秒遅れて付く（ちらつきは S05 で見る） */
  }
  report('操作のあと', diff(await see(page, paged), want(m, paged)));
  if (reload) {
    await t.settle(1250);
    await page.reload();
    m.page = 1;
    await start(page, m, extra);
    await t.settle(120);
    report('再読込のあと', diff(await see(page, paged), want(m, paged)));
  }
  expect.soft(errors.filter((e) => !/console\.warning/.test(e))).toEqual([]);
};
const K = Object.keys(OPS);
test.describe('S0 1つだけ', () => {
  for (const a of K)
    test(`S00 ${a}`, async ({ open }) => {
      await run(open, [a]);
    });
});
test.describe('S1 順番つきの全ペア', () => {
  for (const a of K)
    for (const b of K)
      test(`S01 ${a}→${b}`, async ({ open }) => {
        await run(open, [a, b]);
      });
});
const ENV = {
  ページ送りなし: { extra: 'pagination:false', paged: false },
  保存しない: { extra: 'persistSettings:false', reload: false },
  日本語で始める: {
    extra: "locale:'ja'",
    init: (m) => {
      m.lang = 'ja';
    },
  },
  最初から固定と隠した列: {
    extra: "columns:[{key:'id',pinned:true},'w','n','d',{key:'m',hidden:true}]",
    init: (m) => {
      m.pins = ['id'];
      m.hidden = ['m'];
    },
  },
  高さ300の箱: { body: '<div id="table" style="height:300px"></div>' },
  種類を指定した列: { extra: "columns:['id','w',{key:'n',type:'number'},{key:'d',type:'date'},'m']" },
  formの中: { body: '<form onsubmit="return false"><div id="table"></div></form>' },
};
test.describe('S2 使い方の違い', () => {
  for (const [e, o] of Object.entries(ENV))
    for (const a of K)
      test(`S02 ${e}×${a}`, async ({ open }) => {
        await run(open, [a], o);
      });
});
test.describe('S3 掛け合わせで見つけたもの', () => {
  const base = (t) => t.mount((d) => ({ data: d, fillWidth: false }), mkData(37));
  test('S03 列の幅を自動で合わせても、ほかの列の幅は変わらない', async ({ open }) => {
    const { page, table: t } = await open();
    await base(t);
    await page.locator('#table .excelike-resize[data-resize=w]').dblclick();
    await t.settle(100);
    const w = await page.$$eval('#table th', (e) => e.map((x) => x.offsetWidth));
    expect([w[0], w[2], w[3], w[4]]).toEqual([150, 150, 150, 150]);
  });
  test('S04 数の範囲で絞ったあと、もう一度開いて別の範囲に変えられる', async ({ open }) => {
    const { page, table: t } = await open();
    await base(t);
    for (const v of ['20', '10']) {
      await t.open('n');
      await t.mode('range');
      await page.fill(S.max, v);
      await t.settle();
      await t.ok();
    }
    await t.call((x) => x.sort('n', 'desc'));
    expect((await t.col('n'))[0]).toBe('10');
  });
  test('S05 並べ替えても、条件付き書式の色が途切れない', async ({ open }) => {
    const { page, table: t } = await open();
    await base(t);
    await OPS.書式を付ける(page, t, {});
    await t.settle(300);
    const n = await page.evaluate(() => {
      window.t.sort('n', 'desc');
      return [...document.querySelectorAll('#table td[data-column=n]')].filter((x) => getComputedStyle(x).backgroundColor === 'rgb(255, 0, 0)')
        .length;
    });
    expect(n).toBe(10);
  });
  test('S06 列の設定で全部の列を外しても、戻せる・表が壊れない', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await base(t);
    const all = async (on) => {
      await page.click('#table .excelike-menu-btn');
      await page.click('#table [data-action=columns]');
      if (on) {
        const b = page.locator('[data-role=show-all]');
        if (await b.isEnabled()) await b.click();
      } else for (const c of await page.locator('[data-show]').all()) await c.uncheck();
      const b = page.locator('[data-dialog=columns] .is-primary');
      if (await b.isEnabled()) await b.click();
      else await page.click('[data-dialog=columns] .excelike-dialog-foot .excelike-btn:not(.is-primary)');
      await t.settle();
    };
    await all(false);
    await all(true);
    expect.soft(await page.locator('#table th').count()).toBe(5);
    expect.soft(errors).toEqual([]);
  });
});
void Table;
