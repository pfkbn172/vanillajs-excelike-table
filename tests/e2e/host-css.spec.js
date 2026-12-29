// K. 導入先の CSS — ページ側の CSS が表の見た目と設定を変えない。
// 特定のテーマをまねるのではなく、「CSS の全項目を、別の値で、強い書き方で」指定したページと、何も無いページを比べる。
import { test, expect, S } from './driver.js';

const PAGE = '<main id="main"><div class="entry-content"><div id="table"></div></div></main>';
const TAGS = ['div', 'table', 'colgroup', 'col', 'thead', 'tbody', 'tr', 'th', 'td', 'button', 'input', 'select', 'option', 'label', 'span', 'p', 'h2', 'dialog', 'svg'];
const VALUES =
  '7px|3|0.5|hidden|italic|900|red|block|absolute|center|right|collapse|uppercase|underline|both|all|dotted|inset(3px)|scale(0.9)|blur(1px)|3px 3px red|url(x.png)|"x"|pre|break-all|fixed|fill|stretch|end|none|auto|normal|row-reverse|column|wrap|bottom|under|under dot|serif|wait|1s|x|scroll|contain|multiply|10%|avoid|rtl|isolate-override|1 / 2|border-box|content-box|dark|small-caps|"palt"|round|bevel|layout|size|local|path("M0 0h9v9z")|from-image|optimizeSpeed|evenodd|vertical-rl|dense|10px 20px|sticky|smooth|x mandatory|always|manual|thin|before-edge|middle|painted'.split('|');

/** ページに合わせるもの。わざと受け継ぐ。 */
const PASSED_ON = ['font-family', 'color', 'direction', 'visibility', 'pointer-events', '-webkit-font-smoothing'];

/** ページの中で動く：CSS の項目ごとに、その部品の既定と違う結果になる値を1つ選ぶ。 */
const pick = ([tags, values]) => {
  const probe = document.body.appendChild(document.createElement('div'));
  const style = getComputedStyle(probe);
  const names = [...style].filter((name) => !name.startsWith('--'));
  // 値ごとに計算後の形を見ておく。既定がその形の部品には、2つ目の値を使う
  const options = names.map((name) => {
    const found = new Map();
    for (const value of values.filter((v) => CSS.supports(name, v))) {
      probe.style.setProperty(name, value);
      const shown = style.getPropertyValue(name);
      if (!found.has(shown)) found.set(shown, value);
      probe.style.removeProperty(name);
      if (found.size === 3) break;
    }
    return [name, [...found]];
  });
  probe.remove();
  return Object.fromEntries(
    tags.map((tag) => {
      const element = document.body.appendChild(document.createElement(tag));
      const usual = getComputedStyle(element);
      const chosen = options.flatMap(([name, found]) => {
        const other = found.find(([shown]) => shown !== usual.getPropertyValue(name));
        return other ? [[name, other[1]]] : [];
      });
      element.remove();
      return [tag, chosen];
    }),
  );
};

/** 表の中の、製品の部品すべての計算後の値。セルの中身は導入先のものなので見ない。 */
const snapshot = () => {
  const root = document.querySelector('#table > .excelike');
  const own = [root, ...root.querySelectorAll('*')].filter((e) => !e.closest('td') || e.matches('td, td [class^=excelike-]'));
  return own.map((e) => {
    const style = getComputedStyle(e);
    const shape = e.closest('svg') && !e.matches('svg');
    const names = shape ? ['fill', 'stroke', 'stroke-width', 'display', 'opacity', 'visibility'] : [...style].filter((name) => !name.startsWith('--'));
    return {
      name: `${e.localName}${e.className && !shape ? `.${String(e.getAttribute('class')).split(' ')[0]}` : ''}`,
      style: Object.fromEntries([...names.map((name) => [name, style.getPropertyValue(name)]), ...['::before', '::after'].map((p) => [p, getComputedStyle(e, p).content])]),
    };
  });
};

/** 違いを「項目: 部品」でまとめる。 */
const differences = (plain, hosted) => {
  const found = new Map();
  if (plain.length !== hosted.length) found.set('部品の数', new Set([`${plain.length} → ${hosted.length}`]));
  plain.forEach(({ name, style }, i) => {
    for (const key of Object.keys(style)) if (style[key] !== hosted[i]?.style[key]) found.set(key, (found.get(key) ?? new Set()).add(name));
  });
  return [...found].map(([key, names]) => `${key}: ${[...names].join(' ')}`);
};

const mount = (t) =>
  t.mount(() => ({
    data: Array.from({ length: 30 }, (_, i) => ({ name: `name ${i % 4}`, n: i * 100, day: new Date(2026, i % 12, 1 + (i % 28)), state: 'open' })),
    columns: [{ key: 'name' }, { key: 'n', type: 'number' }, { key: 'day', type: 'date', sortable: false }, window.ColumnHelpers.status('state', 'State', { open: '#cc0000' }), window.ColumnHelpers.actions('Actions', [{ key: 'edit', label: 'Edit' }])],
    rules: [{ column: 'n', operator: 'greater', value: 500, format: { backgroundColor: '#ffeeaa' } }],
    pinned: ['name'],
  }));

const SCREENS = {
  表: async () => {},
  文字の候補: (page, t) => t.open('name'),
  日付の候補: (page, t) => t.open('day'),
  数の範囲: async (page, t) => {
    await t.open('n');
    await t.mode('range');
  },
  メニュー: async (page, t) => {
    await page.locator(t.sel(S.menu)).click();
    await page.locator(t.sel('[data-action="fontSize"]')).click();
  },
  列の設定: (page, t) => t.menu('columns'),
  色の決まり: (page, t) => t.menu('rules'),
  色の決まりを足す: async (page, t) => {
    await t.menu('rules');
    await page.locator('.excelike-dialog-body > .excelike-btn').click();
  },
  元に戻す確認: (page, t) => t.menu('reset'),
  '文字の大きさ 最大・余白 広い・折り返し': async (page, t) => {
    await t.menu('fontSize', 'largest');
    await t.menu('cellPadding', 'wide');
    await t.menu('wrapText');
  },
  '文字の大きさ 最小・余白 狭い・暗い配色': async (page, t) => {
    await t.menu('fontSize', 'smallest');
    await t.menu('cellPadding', 'narrow');
    await t.menu('theme', 'dark');
  },
};

const see = async (open, show, head = '') => {
  const { page, table } = await open({ body: PAGE, head: `${head}<style>*{caret-color:transparent!important}</style>` });
  await mount(table);
  await show(page, table);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
  // 矢印の回転の途中を測らない（混んだ環境では250ミリ秒でも終わらない）
  await page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSTransition).forEach((a) => a.finish()));
  return page.evaluate(snapshot);
};

let hostile;
const hostileCss = async (open) => {
  if (hostile) return hostile;
  const { page } = await open({ body: PAGE, css: false });
  const rules = await page.evaluate(pick, [TAGS, VALUES]);
  const text = (list) => list.map(([name, value]) => `${name}:${value}`).join(';');
  hostile = TAGS.map((tag) => `#main #table ${tag}{${text(rules[tag])}}`).join('\n');
  hostile += `\n#main #table :is(${TAGS})::before,#main #table :is(${TAGS})::after{content:"x";display:block}\n#main #table svg *{fill:red;stroke:red;stroke-width:9;display:none;opacity:0.5}`;
  expect(rules.td.length, '試せた項目の数').toBeGreaterThan(200);
  return hostile;
};

test.describe('K 導入先の CSS', () => {
  test.describe.configure({ timeout: 90_000 });   // CSS の全項目を比べるので、Firefox では特に重い
  for (const [name, show] of Object.entries(SCREENS))
    test(`K01 部品に当たる強い CSS（全項目）が、${name}の見た目を変えない`, async ({ open }) => {
      const css = await hostileCss(open);
      const plain = await see(open, show);
      const hosted = await see(open, show, `<style>${css}</style>`);
      expect(differences(plain, hosted)).toEqual([]);
    });

  test('K02 周りから受け継ぐ指定は、書体・文字の色・向き・隠す・押せなくする、のほかは表に届かない', async ({ open }) => {
    const { page } = await open({ body: PAGE, css: false });
    const inherited = await page.evaluate(
      ([values, passedOn]) => {
        const outer = document.querySelector('#main');
        const inner = document.querySelector('#table').appendChild(document.createElement('span'));
        const style = getComputedStyle(inner);
        return [...style].flatMap((name) => {
          if (passedOn.includes(name) || /^--|writing-mode/.test(name)) return []; // 縦書きは、周りの箱の幅そのものを変える
          const before = style.getPropertyValue(name);
          const value = values.find((v) => {
            outer.style.cssText = `${name}:${v}`;
            return getComputedStyle(outer).getPropertyValue(name) === style.getPropertyValue(name) && style.getPropertyValue(name) !== before;
          });
          outer.style.cssText = '';
          return value ? [[name, value]] : [];
        });
      },
      [VALUES, PASSED_ON],
    );
    expect(inherited.length, '試せた項目の数').toBeGreaterThan(20);
    const plain = await see(open, () => {});
    const hosted = await see(open, () => {}, `<style>#main{${inherited.map(([name, value]) => `${name}:${value}`).join(';')}}</style>`);
    expect(differences(plain, hosted)).toEqual([]);
  });

  test('K03 WordPress のテーマの書き方のページで、文字の大きさの5段階が見出し・セル・ページ送りに効く', async ({ open }) => {
    const { page, table } = await open({
      body: '<div class="entry-body"><div id="table"></div></div>',
      head: '<script>document.documentElement.classList.add("x");addEventListener("DOMContentLoaded",()=>document.body.classList.add("theme-v2"))</script><style>body.theme-v2 .entry-body table{width:100%;border-collapse:collapse;font-size:.9375rem;line-height:1.7}body.theme-v2 .entry-body thead th{font-size:.8125rem}body.theme-v2 .entry-body td{padding:.75em 1em}</style>',
    });
    await mount(table);
    const seen = {};
    for (const size of ['smallest', 'small', 'medium', 'large', 'largest']) {
      await table.menu('fontSize', size);
      seen[size] = await page.evaluate(() => ['th .excelike-title', 'td', '.excelike-info', '.excelike-page'].map((s) => parseFloat(getComputedStyle(document.querySelector(`#table ${s}`)).fontSize)));
      await page.keyboard.press('Escape');
    }
    expect(seen).toEqual({ smallest: [10, 10, 10, 10], small: [12, 12, 12, 12], medium: [14, 14, 14, 14], large: [18, 18, 18, 18], largest: [22, 22, 22, 22] });
  });
});
