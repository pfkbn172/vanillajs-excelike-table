// K. 安全  L. だれでも使える（a11y）  M. 日本語と英語
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect, S } from './driver.js';
const X = '<img src=x onerror="window.pwned=(window.pwned||0)+1">"\'><script>window.pwned=1</script>';
const pwned = (page) => page.evaluate(() => window.pwned);
test.describe('K 安全', () => {
  const at = {
    セルの値: (x) => ({ data: [{ a: x }, { a: 'b' }] }),
    列の題名: (x) => ({ data: [{ a: 1 }], columns: [{ key: 'a', title: x }] }),
    列のキー: (x) => ({ data: [{ [x]: 'v' }, { [x]: 'w' }] }),
    日付の列の値: (x) => ({ data: [{ a: '2026-01-01' }, { a: x }] }),
    表のID: (x) => ({ tableId: x, data: [{ a: 1 }] }),
    '補助関数 status の値': (x) => ({ data: [{ a: x }], columns: [window.ColumnHelpers.status('a', x, { [x]: '#f00' })] }),
    '補助関数 status の色': (x) => ({ data: [{ a: 'k' }], columns: [window.ColumnHelpers.status('a', 'a', { k: x })] }),
    '補助関数 number の通貨': (x) => ({ data: [{ a: 1 }], columns: [window.ColumnHelpers.number('a', 'a', { currency: x })] }),
    '補助関数 actions の名前': (x) => ({ data: [{ id: x }], columns: [window.ColumnHelpers.actions(x, [{ key: x, label: x }])] }),
    言語の文言: (x) => ({ data: [{ a: 1 }], i18nMessages: { 'menu.columnSettings': x, 'pagination.next': x, 'filter.ok': x, 'cf.title': x } }),
  };
  for (const [name, f] of Object.entries(at))
    test(`K01 ${name}に仕込んだHTMLが、どの画面でも動かない`, async ({ open }) => {
      const { page, table: t } = await open();
      await t.mount(f, X);
      const go = async (g) => {
        await g().catch(() => {});
        await t.settle(50);
      };
      await go(async () => {
        await page.locator('#table .excelike-filter').first().click({ timeout: 800 });
      });
      await go(() => page.locator(S.pop).first().hover({ timeout: 500 }));
      await go(() => page.keyboard.press('Escape'));
      await go(() => page.locator('#table td').first().hover({ timeout: 500 }));
      await go(() => page.locator('#table .excelike-title').first().hover({ timeout: 500 }));
      await go(async () => {
        await page.click(S.menu, { timeout: 800 });
        await page.click('[data-action=columns]', { timeout: 800 });
      });
      await go(() => page.click('[data-dialog=columns] .is-primary', { timeout: 500 }));
      await go(async () => {
        await page.click(S.menu, { timeout: 800 });
        await page.click('[data-action=rules]', { timeout: 800 });
        await page.click('[data-dialog=rules] [data-role=add]', { timeout: 800 });
      });
      await t.settle(60);
      expect(await pwned(page)).toBeUndefined();
    });
  for (const field of ['name', 'value', 'column', 'id', 'backgroundColor'])
    test(`K02 条件付き書式の ${field} に仕込んだHTMLが動かない（保存データ経由も）`, async ({ open }) => {
      const { page, table: t } = await open();
      await t.mount(() => ({ data: [{ a: 1 }] }));
      await t.call(
        (x, f, bad) => {
          const r = {
            name: 'r',
            condition: { column: 'a', operator: 'equals', value: '1', dataType: 'text' },
            format: { backgroundColor: '#ff0000' },
          };
          if (f === 'value' || f === 'column') r.condition[f] = bad;
          else if (f === 'backgroundColor') r.format[f] = bad;
          else r[f] = bad;
          try {
            x.setRules([r]);
          } catch {
            /* 断られるなら安全 */
          }
        },
        field,
        X,
      );
      await t.settle(200);
      const again = async () => {
        await t.menu('rules');
        await t.settle(60);
        await page
          .locator('[data-role=edit]')
          .first()
          .click({ timeout: 800 })
          .catch(() => {});
        await t.settle(60);
      };
      await again();
      expect.soft(await pwned(page), 'その場').toBeUndefined();
      await page.reload();
      await t.mount(() => ({ data: [{ a: 1 }] }));
      await again();
      expect.soft(await pwned(page), '再読込後').toBeUndefined();
    });
  test('K03 保存された設定に仕込んでも動かない', async ({ open }) => {
    const { page, table: t } = await open();
    const mk = () => ({
      data: [
        { a: 'x', b: 1 },
        { a: 'y', b: 2 },
      ],
    });
    await t.mount(mk);
    await t.sort('a');
    await t.settle(1300);
    const keep = await page.evaluate((x) => {
      const walk = (o) => {
        for (const k in o)
          if (o[k] && typeof o[k] === 'object') walk(o[k]);
          else if (typeof o[k] === 'string') o[k] = x;
        return o;
      };
      return Object.fromEntries(
        Object.entries(localStorage).map(([k, v]) => {
          try {
            return [k, JSON.stringify(walk(JSON.parse(v)))];
          } catch {
            return [k, x];
          }
        }),
      );
    }, X);
    await page.reload();
    await page.evaluate((k) => {
      localStorage.clear();
      Object.entries(k).forEach(([a, b]) => localStorage.setItem(a, b));
    }, keep);
    await t.mount(mk);
    await t.open('a').catch(() => {});
    await t.settle(80);
    expect.soft(await pwned(page)).toBeUndefined();
    expect.soft(await t.rows()).toBe(2);
  });
  test('K04 Object.prototype を汚さない', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(() => ({ data: [JSON.parse('{"a":1,"__proto__":{"bad":1}}')] }));
    await t.call((x) => {
      x.setFilters(JSON.parse('{"__proto__":["bad"],"constructor":["y"]}'));
    });
    expect(await page.evaluate(() => [{}.bad, Object.keys(Object.prototype).length])).toEqual([undefined, 0]);
  });
  test('K05 厳しい CSP（style-src も self だけ）で、見た目も操作も同じ', async ({ open }) => {
    const {
      page,
      table: t,
      errors,
    } = await open({ headers: { 'Content-Security-Policy': "default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'self'" } });
    await t.mount(() => ({ data: Array.from({ length: 30 }, (_, i) => ({ a: 'xy'[i % 2], n: i, d: '2026-01-05' })) }));
    for (const c of ['a', 'n', 'd']) {
      await t.open(c);
      await t.cancel();
    }
    await t.menu('theme', 'dark');
    await t.menu('rules');
    await page.click('[data-dialog=rules] [data-role=add]');
    expect(errors).toEqual([]);
  });
  test('K06 外への通信をしない', async ({ open }) => {
    const { page, table: t } = await open();
    const urls = [];
    page.on('request', (r) => urls.push(r.url()));
    await t.mount(() => ({ data: [{ a: 'x' }] }));
    await t.menu('theme', 'dark');
    await t.menu('rules');
    await t.settle(200);
    expect(urls.filter((u) => !/^(data|blob):/.test(u))).toEqual([]);
  });
  test('K07 window に増やす名前は、説明書にある3つだけ', async ({ open }) => {
    const { page } = await open({ html: '<!doctype html><iframe></iframe><script src="/t.js"></script>' });
    expect(
      await page.evaluate(() => {
        const f = document.querySelector('iframe').contentWindow;
        return Object.getOwnPropertyNames(window)
          .filter((k) => !(k in f) && !/^\d+$/.test(k))
          .sort();
      }),
    ).toEqual(['ColumnHelpers', 'ExceLikeTable', 'TABLE_CONFIG']);
  });
});
const AXE = fileURLToPath(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url));
const axe = async (page, scope) => {
  await page.evaluate(readFileSync(AXE, 'utf8'));
  return page.evaluate(
    async (s) =>
      (await window.axe.run(s, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map(
        (v) => `${v.id}(${v.impact})×${v.nodes.length}`,
      ),
    scope,
  );
};
const thirty = () => ({
  locale: 'ja',
  data: Array.from({ length: 30 }, (_, i) => ({ v: 'xy'[i % 2], n: i, d: `2026-01-${String(i + 1).padStart(2, '0')}` })),
});
test.describe('L a11y', () => {
  const at = {
    表: async () => {},
    値の小窓: (p, t) => t.open('v'),
    数の小窓: (p, t) => t.open('n'),
    日付の小窓: (p, t) => t.open('d'),
    メニュー: (p) => p.click(S.menu),
    列の設定: (p, t) => t.menu('columns'),
    条件付き書式: (p, t) => t.menu('rules'),
    書式の編集: async (p, t) => {
      await t.menu('rules');
      await p.click('[data-dialog=rules] [data-role=add]');
    },
    消去の確認: (p, t) => t.menu('reset'),
  };
  for (const [name, f] of Object.entries(at))
    test(`L01 自動検査（axe・WCAG 2.2 AA）: ${name}`, async ({ open }) => {
      const { page, table: t } = await open();
      await t.mount(thirty);
      await f(page, t);
      await t.settle(100);
      expect(await axe(page, 'body')).toEqual([]);
    });
  for (const th of ['classic', 'modern', 'professional', 'ocean', 'dark', 'subtle', 'vibrant', 'nature'])
    test(`L02 ${th}: 文字の見やすさ（固定列・小窓も）`, async ({ open }) => {
      const { page, table: t } = await open();
      await t.mount(() => ({
        locale: 'ja',
        data: [
          { a: '東京', b: 1 },
          { a: '大阪', b: 2 },
        ],
        columns: [{ key: 'a', pinned: true }, 'b'],
      }));
      await t.call((x, y) => x.applyTheme(y), th);
      await t.open('a');
      const r = await axe(page, 'body');
      expect(r.filter((x) => /contrast/.test(x))).toEqual([]);
    });
  const tabTo = async (page, sel, max = 40) => {
    for (let i = 0; i < max; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate((s) => document.activeElement?.closest(s) !== null, sel)) return true;
    }
    return false;
  };
  test('L03 キーボードだけで並べ替えられ、読み上げにも伝わる', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(thirty);
    expect.soft(await tabTo(page, 'th :is(.excelike-sort,.excelike-title,button:not(.excelike-filter))'), 'Tab で届く').toBe(true);
    await page.keyboard.press('Enter');
    await t.settle();
    expect.soft(await page.locator('#table th[aria-sort=ascending], #table th[aria-sort=descending]').count(), 'aria-sort').toBe(1);
  });
  test('L04 キーボードだけで絞り込み、終わったら元のボタンに戻る', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(thirty);
    await page.locator('#table .excelike-filter[data-column=v]').focus();
    await page.keyboard.press('Enter');
    await t.settle(100);
    expect.soft(await page.evaluate((s) => document.activeElement?.closest(s) !== null, S.pop), 'フォーカスが小窓に入る').toBe(true);
    await page.locator(`${S.pop} ${S.option}:not(.is-all) input`).first().focus();
    await page.keyboard.press('Space');
    await page.locator(S.ok).focus();
    await page.keyboard.press('Enter');
    await t.settle(100);
    expect.soft(await t.text(S.info)).toContain('15');
    expect.soft(await page.evaluate(() => document.activeElement?.matches('.excelike-filter[data-column=v]')), '元のボタンに戻る').toBe(true);
  });
  test('L05 小窓の中を Tab で回っても外に出ない', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(thirty);
    await t.open('v');
    await page.locator(S.ok).focus();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      if (!(await page.evaluate((s) => document.activeElement?.closest(s) !== null, S.pop))) expect(false, `${i + 1}回目で外に出た`).toBe(true);
    }
  });
  test('L06 次のページを Enter で続けて押せる（フォーカスが消えない）', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(thirty);
    await page.locator('[data-page]').last().focus();
    await page.keyboard.press('Enter');
    await t.settle(60);
    await page.keyboard.press('Enter');
    await t.settle(60);
    expect((await t.text(S.page)).match(/\d+/)[0]).toBe('3');
  });
  test('L07 ⚙️メニューを矢印キーで動き、Esc で閉じて戻る', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(thirty);
    await page.locator(S.menu).focus();
    await page.keyboard.press('Enter');
    await t.settle(60);
    await page.keyboard.press('ArrowDown');
    const a = await page.evaluate(() => document.activeElement?.textContent);
    await page.keyboard.press('ArrowDown');
    const b = await page.evaluate(() => document.activeElement?.textContent);
    expect.soft(a !== b).toBe(true);
    await page.keyboard.press('Escape');
    await t.settle(60);
    expect.soft(await page.locator(`${S.menuBox}:visible`).count()).toBe(0);
    expect.soft(await page.evaluate(() => document.activeElement?.matches('.excelike-menu-btn'))).toBe(true);
  });
  test('L08 結果の件数が変わったことが読み上げられる（aria-live）', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(thirty);
    expect(await page.locator('#table [aria-live], #table [role=status]').count()).toBeGreaterThan(0);
  });
  test('L09 ボタンに名前がある', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(thirty);
    expect(
      await page.$$eval('#table button, #table select', (e) =>
        e
          .filter(
            (b) =>
              !/[A-Za-z0-9ぁ-んァ-ヶ一-龠]/.test(`${b.getAttribute('aria-label') ?? ''}${b.title}${b.tagName === 'SELECT' ? '' : b.textContent}`),
          )
          .map((b) => b.className),
      ),
    ).toEqual([]);
  });
  test('L10 指で押す所の大きさ（24px 以上・WCAG 2.2）', async ({ open }) => {
    const { page, table: t } = await open({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 667 } });
    await t.mount(thirty);
    expect(
      await page.$$eval('#table button:not(:disabled), #table .excelike-sort, #table select', (e) => [
        ...new Set(
          e
            .filter((b) => b.offsetParent && (b.offsetWidth < 24 || b.offsetHeight < 24))
            .map((b) => `${b.className} ${b.offsetWidth}×${b.offsetHeight}`),
        ),
      ]),
    ).toEqual([]);
  });
  test('L11 指でメニューの2段目（テーマ・言語）を選べる', async ({ open }) => {
    const { page, table: t } = await open({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 667 } });
    await t.mount(thirty);
    await page.tap(S.menu);
    await t.settle(60);
    await page.tap('[data-action=theme]');
    await t.settle(300);
    await page.tap('.excelike-choices [data-value=dark]');
    await t.settle(60);
    const b = await page.$eval('#table td', (e) => getComputedStyle(e).backgroundColor);
    expect(b).not.toBe('rgb(255, 255, 255)');
  });
  test('L12 はみ出したセルの全文を、マウスなしでも読める', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(() => ({ data: [{ a: '長い文字'.repeat(40) }] }));
    await t.menu('wrapText');
    expect(await page.$eval('#table td', (e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight)).toBe(true);
  });
});
test.describe('M 文言', () => {
  const EN_OK = /^(id|v|n|d|x|y|OK|CSV|Classic|Modern|LocalStorage|English|px|cm|[\d.\-/()\s]*)$/i;
  const texts = (page) =>
    page.evaluate(() => {
      const out = new Set();
      for (const e of document.querySelectorAll('body *:not(script):not(style)')) {
        for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent.trim()) out.add(n.textContent.trim());
        for (const a of ['title', 'placeholder', 'aria-label']) if (e.getAttribute(a)) out.add(e.getAttribute(a));
      }
      return [...out];
    });
  const every = async (page, t) => {
    const all = new Set();
    const add = async () => (await texts(page)).forEach((x) => all.add(x));
    await add();
    for (const c of ['v', 'n', 'd']) {
      await t.open(c);
      await add();
      if (c !== 'v') {
        await t.mode('range');
        await add();
      }
      await t.cancel();
    }
    await page.click(S.menu);
    await add();
    await page.click('[data-action=columns]');
    await add();
    await page.locator('[data-dialog=columns] .is-primary').click();
    await t.call((x) => x.setRules([{ column: 'n', operator: 'less', value: '3' }]));
    await t.menu('rules');
    await add();
    await page.click('[data-dialog=rules] [data-role=add]');
    await add();
    await page.reload();
    await t.mount(thirty);
    await t.menu('reset');
    await add();
    return [...all];
  };
  test('M01 日本語の表示に、訳していない英語が残っていない', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(thirty);
    const left = (await every(page, t)).filter((x) => /[A-Za-z]{2,}/.test(x) && !/[ぁ-んァ-ヶ一-龠]/.test(x) && !EN_OK.test(x));
    expect(left).toEqual([]);
  });
  test('M02 英語の表示に、日本語が残っていない・記号（menu.xxx）が出ない', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(() => ({ data: Array.from({ length: 30 }, (_, i) => ({ v: 'xy'[i % 2], n: i, d: '2026-01-05' })) }));
    await t.open('d');
    const x = await texts(page);
    await t.cancel();
    await t.open('n');
    x.push(...(await texts(page)));
    await t.cancel();
    await page.click(S.menu);
    x.push(...(await texts(page)));
    expect(x.filter((y) => (/[ぁ-んァ-ヶ一-龠]/.test(y) && y !== '日本語') || /^[a-z]+\.[a-zA-Z.]+$/.test(y))).toEqual([]);
  });
  test('M03 i18nMessages は型定義の形（言語ごと）で効く', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(() => ({ locale: 'ja', data: [{ a: 1 }], i18nMessages: { ja: { 'pagination.next': '次へ!' } } }));
    expect(await page.getAttribute('[data-page=next]', 'aria-label')).toBe('次へ!');
  });
  for (const [l, re] of [
    ['ja-JP', /件|ページ/],
    ['en-US', /^1-1 of 1/],
    ['fr', /^1-1 of 1/],
    ['en_US', /^1-1 of 1/],
  ])
    test(`M04 locale: "${l}"`, async ({ open }) => {
      const { table: t } = await open();
      await t.mount((x) => ({ locale: x, data: [{ a: 1 }] }), l);
      expect(await t.text(S.pager)).toMatch(re);
    });
  test('M05 setLanguage で、見えている文言が全部変わる', async ({ open }) => {
    const { page, table: t } = await open();
    await t.mount(() => ({
      data: [
        { v: 'x', n: 1 },
        { v: 'y', n: 2 },
      ],
    }));
    await t.call((x) => x.setLanguage('ja'));
    await page.click(S.menu);
    expect((await texts(page)).filter((x) => /[A-Za-z]{3,}/.test(x) && !/[ぁ-んァ-ヶ一-龠]/.test(x) && !EN_OK.test(x))).toEqual([]);
  });
  test('M06 1件のときの英語（1 items にならない）', async ({ open }) => {
    const { table: t } = await open();
    await t.mount(() => ({ data: [{ a: 1 }] }));
    expect(await t.text(S.info)).not.toMatch(/\b1 items/);
  });
});
