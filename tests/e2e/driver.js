// 受け入れ検査の「手」。画面の部品の名前を知っているのはこのファイルだけ（改修で名前が変わってもここだけ直す）。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test as base, expect } from '@playwright/test';

const dist = (f) => readFileSync(fileURLToPath(new URL(`../../dist/${f}`, import.meta.url)), 'utf8');
const JS = dist('excelike-table.browser.js');
const CSS = dist('excelike-table.css');
const BODY = '<div id="table"></div>';
export const HTML = (body = BODY, { head = '', css = true } = {}) =>
  `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>t</title>${css ? '<link rel="stylesheet" href="/t.css">' : ''}${head}</head><body style="margin:20px;font-family:sans-serif">${body}<script src="/t.js"></script></body></html>`;

export const S = {
  row: 'tbody tr',
  cell: 'td[data-column]',
  funnel: '.excelike-filter',
  pop: '.excelike-filter-popup',
  check: '.excelike-option input',
  all: '.excelike-option.is-all input',
  ok: '.excelike-filter-popup [data-role=ok]',
  cancel: '.excelike-filter-popup [data-role=cancel]',
  clear: '.excelike-filter-popup [data-role=clear]',
  tab: '.excelike-tab',
  search: '[data-role=search]',
  option: '.excelike-option',
  min: '[data-role=min]',
  max: '[data-role=max]',
  from: '[data-role=from]',
  to: '[data-role=to]',
  blanks: '[data-role=blanks]',
  menu: '.excelike-menu-btn',
  menuBox: '.excelike-menu',
  pager: '.excelike-foot',
  size: '.excelike-page-size',
  info: '.excelike-info',
  page: '.excelike-page',
  active: '.excelike-filter.is-active',
  scroll: '.excelike-scroll',
  title: '.excelike-title',
  sort: '.excelike-sort',
  resize: '.excelike-resize',
  dialog: (name) => `[data-dialog=${name}]`,
  dialogOk: '.excelike-dialog .is-primary',
};

export class Table {
  constructor(page, root = '#table') {
    this.page = page;
    this.root = root;
  }
  sel(s) {
    return `${this.root} ${s}`;
  }
  async settle(ms = 40) {
    await this.page.waitForTimeout(ms);
  }
  /** make はページの中で動く関数。Date や render も渡せる。 */
  async mount(make, arg) {
    await this.page.evaluate(
      async ([src, root, a]) => {
        window.t = new window.ExceLikeTable(root, (0, eval)(`(${src})`)(a));
        window.t0 = window.t;
        await new Promise((r) => setTimeout(r, 60));
      },
      [make.toString(), this.root, arg],
    );
    return this;
  }
  /** 値の並びから id つきの表を作る。v は構造化複製で渡るので Date も undefined も入る。 */
  async values(vals, opts = {}) {
    await this.page.evaluate(
      async ([vs, o, root]) => {
        window.t = new window.ExceLikeTable(root, {
          pagination: false,
          columns: [{ key: 'id', filterable: false }, { key: 'v', ...o.col }, { key: 'w' }],
          data: vs.map((v, i) => ({ id: i, v, w: `w${i % 2}` })),
          ...o.table,
        });
        await new Promise((r) => setTimeout(r, 60));
      },
      [vals, opts, this.root],
    );
    return this;
  }
  ids() {
    return this.page.$$eval(this.sel('tbody td[data-column="id"]'), (e) => e.map((x) => Number(x.textContent)));
  }
  col(k) {
    return this.page.$$eval(this.sel(`tbody td[data-column="${k}"]`), (e) => e.map((x) => x.textContent));
  }
  rows() {
    return this.page.locator(this.sel(S.row)).count();
  }
  async open(col = 'v') {
    await this.page.locator(this.sel(`${S.funnel}[data-column="${col}"]`)).click();
    await this.page.locator(S.pop).waitFor({ timeout: 2000 });
    await this.settle();
  }
  async mode(m) {
    const tab = this.page.locator(`${S.tab}[data-mode="${m}"]`);
    if (await tab.count()) {
      await tab.click();
      await this.settle();
    }
  }
  async ok() {
    await this.page.locator(S.ok).click({ timeout: 2000 });
    await this.settle();
  }
  async cancel() {
    await this.page.locator(S.cancel).click({ timeout: 2000 });
    await this.settle();
  }
  async clear() {
    await this.page.locator(S.clear).click({ timeout: 2000 });
    await this.settle();
  }
  /** 候補の一覧（「すべて選択」を除く）。label は件数を外した文字。 */
  options() {
    return this.page.$$eval(`${S.pop} ${S.option}:not(.is-all)`, (e) =>
      e.map((o, i) => {
        const count = o.querySelector('.excelike-option-count')?.textContent ?? '';
        return {
          i,
          label: o.querySelector('.excelike-option-text').textContent,
          count,
          checked: o.querySelector('input').checked,
          shown: o.offsetParent !== null,
        };
      }),
    );
  }
  async toggle(i, on) {
    await this.page.locator(`${S.pop} ${S.option}:not(.is-all) input`).nth(i).setChecked(on, { timeout: 2000 });
    await this.settle(10);
  }
  async all(on) {
    const c = this.page.locator(`${S.pop} ${S.all}`);
    if ((await c.isChecked()) !== on) await c.click({ timeout: 2000 });
    if ((await c.isChecked()) !== on) await c.click();
    await this.settle(10);
  }
  marks() {
    return this.page.$$eval(this.sel(S.funnel), (e) => e.filter((x) => x.classList.contains('is-active')).map((x) => x.dataset.column));
  }
  text(s) {
    return this.page
      .locator(this.sel(s))
      .innerText()
      .then((x) => x.replace(/\s+/g, ' ').trim());
  }
  async sort(col, times = 1) {
    for (let i = 0; i < times; i++) {
      await this.page.locator(this.sel(`.excelike-sort[data-column="${col}"]`)).click();
      await this.settle(10);
    }
  }
  async menu(action, sub) {
    await this.page.locator(this.sel(S.menu)).click();
    await this.page.locator(this.sel(`[data-action="${action}"]`)).click();
    if (sub) await this.page.locator(this.sel(`[data-action="${action}"] + .excelike-choices [data-value="${sub}"]`)).click();
    await this.settle();
  }
  call(fn, ...args) {
    return this.page.evaluate(([src, a]) => (0, eval)(`(${src})`)(window.t, ...a), [fn.toString(), args]);
  }
}

const make = async (browser, { body, head, css, html, headers, ...context }) => {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, timezoneId: 'Asia/Tokyo', locale: 'ja-JP', ...context });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && !/favicon|Failed to load resource/.test(m.text())) errors.push(`console.${m.type()}: ${m.text()}`);
  });
  const doc = html ?? HTML(body, { head, css });
  await ctx.route('**/*', (r) => {
    const { pathname } = new URL(r.request().url());
    if (pathname === '/t.js') return r.fulfill({ contentType: 'text/javascript', body: JS });
    if (pathname === '/t.css') return r.fulfill({ contentType: 'text/css', body: CSS });
    return r.fulfill({ contentType: 'text/html', body: doc, headers });
  });
  return { ctx, page, errors };
};
/** 使っていないページを、いくつまで開いたままにするか。 */
const KEEP = 1;

export { expect };
export const test = base.extend({
  /** 同じ設定のページは使い回す（毎回、保存を消して開き直す）。検査どうしは影響しない。溜めると重い（WebKit は1ページ約400MB）。 */
  pool: [
    async ({ browser }, use) => {
      const pool = new Map();
      await use({ browser, pool });
      for (const p of pool.values()) await p.ctx.close();
    },
    { scope: 'worker' },
  ],
  /** open({ body, head, timezoneId, viewport … }) → { page, table, errors, ctx } */
  open: async ({ pool: { browser, pool } }, use) => {
    const used = new Set();
    const drop = async (key) => {
      await pool.get(key)?.ctx.close();
      pool.delete(key);
    };
    await use(async (options = {}) => {
      const key = JSON.stringify(options);
      let p = used.has(key) ? null : pool.get(key);
      if (!p || p.page.isClosed()) {
        p = await make(browser, options);
        if (!used.has(key)) pool.set(key, p);
      }
      used.add(key);
      for (const old of [...pool.keys()].filter((k) => !used.has(k)).slice(0, -KEEP)) await drop(old);
      await p.page.mouse.move(0, 0);
      await p.page.goto('http://acceptance.test/');
      if (
        await p.page.evaluate(() => {
          try {
            const n = localStorage.length;
            localStorage.clear();
            sessionStorage.clear();
            return n;
          } catch {
            return 0;
          }
        })
      )
        await p.page.goto('http://acceptance.test/').then(() =>
          p.page.evaluate(() => {
            try {
              localStorage.clear();
            } catch {
              /* 使えない設定の検査 */
            }
          }),
        );
      p.errors.length = 0;
      return { page: p.page, table: new Table(p.page), errors: p.errors, ctx: p.ctx };
    });
    // 失敗した検査のページは持ち越さない
    if (test.info().status !== 'passed') for (const key of used) await drop(key);
  },
});
export { CSS, JS };
export const seq = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i));
