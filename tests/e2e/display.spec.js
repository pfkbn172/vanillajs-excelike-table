// R. 表示 — 見た目を変える14の設定を掛け合わせ（どの3つの組み合わせも必ず出る）、それぞれで全部の画面を開いて測る。
import { test, expect } from './driver.js';
import { look } from './look.js';
import { covering, VP } from './display-settings.js';
import { prepare, bodyOf } from './display-page.js';
const { rows } = covering(7, 4);
const PX = { smallest: 10, small: 12, medium: 14, large: 18, largest: 22 };
const pop = '.excelike-filter-popup';
const click = (s) => ({ click: s });
/** 手順を順番に行う。押す物が出るまで待ち（最大1.5秒）、最初から無い時（列が足りない等）は false。 */
const act = (page, steps) =>
  page.evaluate(async (list) => {
    for (const [i, s] of list.entries()) {
      if (typeof s === 'string') {
        (0, eval)(s);
        continue;
      }
      let e;
      for (let n = 0; n < (i ? 75 : 1); n++) {
        e = document.querySelector(s.click);
        if (e && e.getClientRects().length + (s.click.includes('data-action') ? 1 : 0)) break;
        e = null;
        await new Promise((r) => setTimeout(r, 20));
      }
      if (!e) return i ? s.click : false;
      e.click();
    }
    return true;
  }, [steps].flat().filter(Boolean));
/** 画面の一覧。go で出し、scope の中を測り、back でしまう。列が足りない・押す所が無い時は飛ばす。 */
export const STATES = [
  ['ふだん', null, '#table'],
  [
    '横に送る',
    `document.querySelector('#table .excelike-scroll').scrollLeft=200`,
    '#table',
    `document.querySelector('#table .excelike-scroll').scrollLeft=0`,
  ],
  [
    '縦に送る',
    `document.querySelector('#table .excelike-scroll').scrollTop=80`,
    '#table',
    `document.querySelector('#table .excelike-scroll').scrollTop=0`,
  ],
  [
    '並べ替えと絞り込みが効いた表',
    `window.t.sort('c0','asc');window.t.getData().length>1&&window.t.setFilters({c4:['済']})`,
    '#table',
    `window.t.clearAllFilters();window.t.sort('c0',null)`,
  ],
  ['⚙️メニュー', click('#table .excelike-menu-btn'), '#table .excelike-menu', click('#table .excelike-menu-btn')],
  ...['fontSize', 'cellPadding', 'language', 'theme'].map((k) => [
    `⚙️の2段目 ${k}`,
    [click('#table .excelike-menu-btn'), click(`#table [data-action=${k}]`)],
    '#table .excelike-menu',
    click('#table .excelike-menu-btn'),
  ]),
  ['絞り込み（文字）', click('#table .excelike-filter[data-column=c4]'), pop, 'window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))'],
  [
    '絞り込み（長い文字）',
    click('#table .excelike-filter[data-column=c0]'),
    pop,
    'window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))',
  ],
  [
    '絞り込み（数の範囲）',
    click('#table .excelike-filter[data-column=c1]'),
    pop,
    'window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))',
  ],
  [
    '絞り込み（数の値）',
    [click('#table .excelike-filter[data-column=c1]'), click('.excelike-tab[data-mode=values]')],
    pop,
    'window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))',
  ],
  [
    '絞り込み（日付）',
    [click('#table .excelike-filter[data-column=c2]'), click('.excelike-btn[data-expand=day]')],
    pop,
    'window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))',
  ],
  [
    '絞り込み（日付の範囲）',
    [click('#table .excelike-filter[data-column=c2]'), click('.excelike-tab[data-mode=range]')],
    pop,
    'window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))',
  ],
  [
    '列の設定',
    [click('#table .excelike-menu-btn'), click('#table [data-action=columns]')],
    '[data-dialog=columns]',
    `document.querySelector('[data-dialog=columns]')?.remove()`,
  ],
  [
    '最初の状態に戻す確認',
    [click('#table .excelike-menu-btn'), click('#table [data-action=reset]')],
    '.excelike-dialog',
    `document.querySelectorAll('.excelike-dialog').forEach(e=>e.remove())`,
  ],
  [
    '条件付き書式',
    [click('#table .excelike-menu-btn'), click('#table [data-action=rules]')],
    '.excelike-dialog',
    `document.querySelectorAll('.excelike-dialog').forEach(e=>e.remove())`,
  ],
  [
    '条件付き書式の編集',
    [click('#table .excelike-menu-btn'), click('#table [data-action=rules]'), click('[data-dialog=rules] [data-role=add]')],
    '.excelike-dialog:last-of-type',
    `document.querySelectorAll('.excelike-dialog').forEach(e=>e.remove())`,
  ],
];
const only = process.env.ONLY?.split(',').map(Number);
let shown = 0;
test.describe('R 表示', () => {
  rows.forEach((o, i) => {
    if (only && !only.includes(i)) return;
    test(`R${String(i).padStart(3, '0')} ${Object.values(o).join('・')}`, async ({ open }) => {
      test.setTimeout(90000);
      const { page, errors } = await open({ viewport: VP[o.画面], body: bodyOf(o) });
      await prepare(page, o);
      const bad = [];
      for (const [state, go, scope, back] of STATES) {
        const did = await act(page, go);
        if (did !== true && did !== false && o.行数) bad.push({ state, check: '開かない', where: did, detail: '' });
        if (did && scope !== '#table')
          await page
            .locator(scope)
            .first()
            .waitFor({ state: 'attached', timeout: 1500 })
            .catch(() => bad.push({ state, check: '開かない', where: scope, detail: '' }));
        await page.waitForTimeout(25);
        if (!did || !(await page.locator(scope).count())) {
          if (did) await act(page, back);
          continue;
        }
        shown++;
        bad.push(
          ...(
            await page.evaluate(
              ([f, a]) => (0, eval)(`(${f})`)(a),
              [
                look.toString(),
                {
                  scope,
                  state,
                  font: PX[o.文字],
                  lang: o.言語,
                  col: JSON.stringify(go)?.match(/excelike-filter\[data-column=(c\d)/)?.[1],
                  dark: o.テーマ === 'dark' ? 0.03 : undefined,
                },
              ],
            )
          ).map((x) => ({ state, ...x })),
        );
        if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${i}-${STATES.findIndex((s) => s[0] === state)}.png` });
        await act(page, back);
      }
      test.info().annotations.push({ type: 'shown', description: String(shown) }, { type: 'look', description: JSON.stringify(bad) });
      shown = 0;
      expect.soft(bad.map((b) => `${b.state}｜${b.check}｜${b.where}｜${b.detail}`)).toEqual([]);
      expect.soft(errors.filter((e) => !/console\.warning/.test(e))).toEqual([]);
    });
  });
});
