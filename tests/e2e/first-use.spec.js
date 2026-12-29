// L. 初めて使う人がすぐ気づくこと。「文字がある」ではなく「見える・つかめる・読める」を、画面を測って確かめる。
import { test, expect, S } from './driver.js';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };

/** data は [名前, 値, …] を id つきで並べたもの */
const people = (table, options = {}, columns) =>
  table.mount(
    ([o, c]) => ({
      locale: 'ja',
      columns: c,
      data: Array.from({ length: 30 }, (_, i) => ({ id: i + 991, name: `株式会社サンプル ${i}`, state: ['在籍', '休職'][i % 2], price: 1000 * (i + 30), day: `2026/${1 + (i % 12)}/${10 + (i % 18)}`, note: '長い文が入る列。'.repeat(8), done: i % 2 === 0 })),
      ...o,
    }),
    [options, columns],
  );

/** 要素のどこかが、ほかの物に隠れず、画面と親の枠の中に見えているか */
const seen = (locator) =>
  locator.evaluate((e) => {
    const { left, top, width, height } = e.getBoundingClientRect();
    if (!width || !height) return false;
    const points = [0.15, 0.5, 0.85].map((x) => document.elementFromPoint(left + width * x, top + height / 2));
    return points.every((hit) => hit && (e.contains(hit) || hit.contains(e)));
  });

/** セルの文字が何行に分かれているか */
const lines = (page, column, part = 'tbody td') =>
  page.$$eval(`${part}[data-column="${column}"]`, (cells) =>
    Math.max(
      ...cells.map((td) => {
        const range = document.createRange();
        range.selectNodeContents(td.querySelector('.excelike-title') ?? td);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      }),
    ),
  );

const contrast = (locator) =>
  locator.evaluate((e) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const light = (color) => {
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const style = getComputedStyle(e);
    let on = e;
    while (getComputedStyle(on).backgroundColor === 'rgba(0, 0, 0, 0)') on = on.parentElement;
    const [a, b] = [light(style.color), light(getComputedStyle(on).backgroundColor)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });

test.describe('L 初めて使う人の目', () => {
  test('L01 列を2つ固定してスマホで横に送っても、固定した列の上に別の列がかぶさらない', async ({ open }) => {
    const { page, table } = await open(PHONE);
    await people(table, {}, [{ key: 'id', pinned: true, width: 150 }, { key: 'name', pinned: true, width: 150 }, 'state', 'price', 'day']);
    for (const left of [60, 150, 230]) {
      await page.locator(S.scroll).evaluate((e, x) => { e.scrollLeft = x; }, left);
      expect(await seen(page.locator('tbody td[data-column=id]').first()), `${left}px 送った時のセル`).toBe(true);
      expect(await seen(page.locator('thead th[data-column=id] .excelike-title')), `${left}px 送った時の見出し`).toBe(true);
    }
  });

  const PLACES = {
    'flex の残りの幅': ['.w{display:flex}aside{width:220px;flex:none}main{flex:1}', '<div class="w"><aside>menu</aside><main><div id="table"></div></main></div>'],
    'grid の 1fr': ['.w{display:grid;grid-template-columns:220px 1fr}', '<div class="w"><aside>menu</aside><main><div id="table"></div></main></div>'],
    fieldset: ['', '<fieldset><legend>x</legend><div id="table"></div></fieldset>'],
    レイアウト用の表: ['.o{width:100%}', '<table class="o"><tr><td><div id="table"></div></td></tr></table>'],
  };
  for (const [name, [css, body]] of Object.entries(PLACES))
    test(`L02 ${name}に置いても、ページは横にはみ出さず、窓を狭めれば縮む`, async ({ open }) => {
      const { page, table } = await open({ head: `<style>${css}</style>`, body });
      await people(table);
      for (const width of [1200, 760]) {
        await page.setViewportSize({ width, height: 800 });
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `画面 ${width}` }).toBeLessThanOrEqual(width);
      }
      await page.setViewportSize({ width: 1200, height: 800 });
      await expect.poll(() => page.locator(S.scroll).evaluate((e) => e.getBoundingClientRect().right)).toBeGreaterThan(1100);
    });

  test('L03 中身の幅で決まる置き場所（inline-block・中央寄せの flex）では、表が必要な幅を取る', async ({ open }) => {
    for (const css of ['#table{display:inline-block}', 'body{display:flex;justify-content:center}']) {
      const { page, table } = await open({ head: `<style>${css}</style>` });
      await people(table, {}, ['id', 'name', 'state', 'price']);
      const { box, content } = await page.locator(S.scroll).evaluate((e) => ({ box: e.clientWidth, content: e.scrollWidth }));
      expect(content, css).toBeLessThanOrEqual(box);
    }
  });

  for (const [name, context] of Object.entries({ PC: {}, スマホ: PHONE }))
    test(`L04 範囲を間違えた時、理由の文が見える（${name}）`, async ({ open }) => {
      const { page, table } = await open(context);
      await people(table, {}, ['name', 'price', 'day']);
      const message = page.locator('.excelike-error');
      await table.open('price');
      await table.mode('range');
      await page.locator(S.min).fill('500');
      await page.locator(S.max).fill('5');
      expect(await seen(message), '下限と上限が逆').toBe(true);
      await page.locator(S.max).fill('');
      await page.locator(S.min).fill('abc');
      expect(await seen(message), '数ではない').toBe(true);
      expect(await seen(page.locator(S.cancel)), 'ボタンも見える').toBe(true);
      await table.cancel();
      await table.open('day');
      await table.mode('range');
      await page.locator(S.from).fill('2026-12-31');
      await page.locator(S.to).fill('2026-01-01');
      expect(await seen(message), '日付').toBe(true);
      expect(await message.innerText()).not.toMatch(/下限|上限/);
    });

  test('L05 範囲のつまみは、端で重なってもつかんで戻せる', async ({ open }) => {
    const { page, table } = await open();
    await people(table, {}, ['name', 'price']);
    await table.open('price');
    await table.mode('range');
    const box = await page.locator('.excelike-slider').boundingBox();
    const [left, right, y] = [box.x + 9, box.x + box.width - 9, box.y + 12];
    const drag = async (from, to) => {
      await page.mouse.move(from, y);
      await page.mouse.down();
      await page.mouse.move(to, y, { steps: 6 });
      await page.mouse.up();
    };
    const value = (s) => page.locator(s).inputValue().then(Number);
    await drag(left, right);
    expect(await value(S.min)).toBe(59000);
    await drag(right, (left + right) / 2);
    expect(await value(S.min), '右端から戻す').toBeLessThan(50000);
    await page.locator(S.min).fill('');
    await drag(right, left);
    expect(await value(S.max)).toBe(30000);
    await drag(left, (left + right) / 2);
    expect(await value(S.max), '左端から戻す').toBeGreaterThan(40000);
  });

  for (const wrapText of [false, true])
    test(`L06 印刷で、数・日付・短い言葉・見出しが途中で折れず、長い URL があっても紙からはみ出さない（折り返す ${wrapText ? 'オン' : 'オフ'}）`, async ({ open }) => {
      const { page, table } = await open({ viewport: { width: 720, height: 1000 } });
      const columns = ['id', { key: 'name', title: 'Customer' }, { key: 'state', title: 'Status' }, 'price', 'day', 'note', 'done'];
      await people(table, { pagination: false, wrapText }, columns);
      await page.evaluate(() => window.t.setData(window.t.getData().map((r, i) => ({ ...r, state: ['Active', 'Paused'][i % 2], day: `2026-01-${10 + (i % 18)}`, note: i ? r.note : `https://example.com/${'path/to/something-'.repeat(8)}` }))));
      await page.emulateMedia({ media: 'print' });
      await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
      for (const column of ['id', 'state', 'price', 'day', 'done']) {
        expect.soft(await lines(page, column), column).toBe(1);
        expect.soft(await lines(page, column, 'thead th'), `${column} の見出し`).toBe(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(720);
      if (wrapText) {
        await page.evaluate(() => window.t.setData(window.t.getData().map((r) => ({ ...r, state: '1行目\n2行目' }))));
        expect(await lines(page, 'state'), '文の中の改行は紙でも残る').toBe(2);
      }
      await page.emulateMedia({ media: null });
    });

  test('L07 Shift+Tab で戻っても、選んでいる所が固定した列や見出しの下に隠れない', async ({ open }) => {
    const { page, table } = await open({ viewport: { width: 700, height: 560 } });
    await table.mount(() => ({
      maxHeight: 260,
      columns: [{ key: 'name', pinned: true, width: 200 }, 'a', 'b', 'c', 'd', window.ColumnHelpers.actions('操作', [{ key: 'e', label: '編集' }])],
      data: Array.from({ length: 10 }, (_, i) => ({ id: i, name: `名前${i}`, a: i, b: `b${i}`, c: `c${i}`, d: `d${i}` })),
    }));
    await page.locator('tbody tr:last-child button').focus();
    const hidden = [];
    for (let i = 0; i < 24; i++) {
      await page.keyboard.press('Shift+Tab');
      const active = page.locator(':focus');
      if (!(await page.evaluate(() => Boolean(document.activeElement.closest('.excelike-scroll th, .excelike-scroll td'))))) break;
      if (!(await seen(active))) hidden.push(await active.evaluate((e) => `${e.className} ${e.closest('[data-column]').dataset.column} ${e.closest('tr').rowIndex}行 ${Math.round(e.getBoundingClientRect().left)}〜 固定の右端 ${Math.round(e.closest('.excelike-scroll').querySelector('th').getBoundingClientRect().right)}`));
    }
    expect(hidden).toEqual([]);
  });

  test('L08 文字の大きさに合わせて、小窓と設定の窓の部品もすべて大きさが変わる', async ({ open }) => {
    const { page, table } = await open();
    await people(table);
    const sizes = {};
    for (const size of ['smallest', 'largest']) {
      await table.menu('fontSize', size);
      await page.keyboard.press('Escape');
      sizes[size] = {};
      const measure = async (name, root) => {
        sizes[size][name] = await page.locator(root).first().evaluate((e) =>
          Object.fromEntries([...e.querySelectorAll('button, input:not([type=color], [type=range]), select, span, p, h2, svg')].filter((x) => x.getClientRects().length && !x.closest('.excelike-table')).map((x, i) => [`${i} ${x.localName}.${String(x.getAttribute('class') ?? x.type)}`, x.getBoundingClientRect().height])));
      };
      await table.open('name');
      await measure('絞り込み', S.pop);
      await table.cancel();
      await table.menu('columns');
      await measure('列の設定', '.excelike-dialog');
      await page.keyboard.press('Escape');
    }
    const still = Object.entries(sizes.largest).flatMap(([name, parts]) => Object.entries(parts).filter(([part, height]) => sizes.smallest[name][part] && !(height > sizes.smallest[name][part] * 1.3)).map(([part, height]) => `${name} ${part} ${sizes.smallest[name][part]} → ${height}`));
    expect(still).toEqual([]);
  });

  test('L09 「折り返す」で、見出しも中身も1つも切れず、数と日付は入る幅があれば折れない', async ({ open }) => {
    const { page, table } = await open(PHONE);
    const cut = () => page.$$eval('.excelike-title, tbody td', (e) => e.filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent));
    const columns = (width) => [{ key: 'name', title: '担当者の名前', width: 90 }, { key: 'price', width }, { key: 'day', width }, { key: 'note', width: 120 }];
    await people(table, { wrapText: true, fontSize: 'largest', fillWidth: false }, columns(150));
    expect(await cut()).toEqual([]);
    expect(await lines(page, 'price')).toBe(1);
    expect(await lines(page, 'day')).toBe(1);
    expect(await lines(page, 'note')).toBeGreaterThan(2);
    // 数・日付の列に混じった文と、足りない幅
    await people(table, { wrapText: true, fontSize: 'largest', fillWidth: false }, columns(60));
    await page.evaluate(() => window.t.setData(window.t.getData().map((r, i) => (i ? r : { ...r, price: '入荷待ち（仕入れ先に確認中です）', day: '未定（お客様の検収が終わりしだい）' }))));
    expect(await cut()).toEqual([]);
  });

  test('L10 説明書の色の例を貼っても、どの配色でも見出しが読める', async ({ open }) => {
    const { readFileSync } = await import('node:fs');
    for (const file of ['README.md', 'README.ja.md']) {
      const example = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8').match(/```css\n(#table \{[\s\S]*?\})\n```/)[1];
      const { page, table } = await open({ head: `<style>${example}</style>` });
      await people(table);
      for (const theme of await page.evaluate(() => window.TABLE_CONFIG.THEMES)) {
        await page.evaluate((name) => window.t.setState({ theme: name }), theme);
        expect.soft(await contrast(page.locator('.excelike-title').first()), `${file} ${theme}`).toBeGreaterThan(4.5);
      }
    }
  });

  test('L11 文字の色だけの決まりは、ダークでも読める', async ({ open }) => {
    const { page, table } = await open();
    const rule = (textColor, column) => ({ column, operator: 'not-equals', value: '-1', format: { textColor } });
    await people(table, { theme: 'dark', rules: [rule('#c00000', 'id'), rule('#0000ff', 'name'), rule('#1f1f1f', 'state'), rule('#ffffff', 'price')] });
    for (const column of ['id', 'name', 'state', 'price']) expect.soft(await contrast(page.locator(`tbody td[data-column=${column}]`).first()), column).toBeGreaterThan(4.5);
    await table.menu('theme', 'classic');
    expect(await contrast(page.locator('tbody td[data-column=id]').first()), '明るい配色では指定どおりの色').toBeCloseTo(6.5, 0);
  });

  test('L12 文字を最大にしても、操作の列のボタンが切れない', async ({ open }) => {
    const { page, table } = await open();
    await table.mount(() => ({ fontSize: 'largest', data: [{ id: 1, name: 'a' }], columns: ['name', window.ColumnHelpers.actions('操作', [{ key: 'e', label: '編集' }, { key: 'd', label: '削除' }])] }));
    const cut = await page.$$eval('.excelike-actions button', (e) => e.filter((x) => x.getBoundingClientRect().right > x.closest('td').getBoundingClientRect().right).map((x) => x.textContent));
    expect(cut).toEqual([]);
  });

  for (const [size, fontSize] of [['標準', 'medium'], ['最大', 'largest']])
    test(`L13 日付の範囲の欄で、年の終わりまで見える（文字 ${size}）`, async ({ open }) => {
      const { page, table } = await open();
      await people(table, { fontSize }, ['name', 'day']);
      await table.open('day');
      await table.mode('range');
      // 欄が自分で決める幅（中身がちょうど入る幅）より狭くなっていないか
      const narrow = await page.$$eval(`${S.from}, ${S.to}`, (inputs) =>
        inputs.map((input) => {
          const now = input.getBoundingClientRect().width;
          input.style.width = 'auto';
          input.style.position = 'fixed';
          const natural = input.getBoundingClientRect().width;
          input.style.cssText = '';
          return now >= natural ? '' : `${Math.round(now)} < ${Math.round(natural)}`;
        }).filter(Boolean),
      );
      expect(narrow).toEqual([]);
    });

  test('L14 指で使う画面では、入力欄の文字が16px以上（iPhone は小さいと画面ごと拡大する）', async ({ open }) => {
    const { page, table } = await open(PHONE);
    await people(table);
    test.skip(!(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)), 'このブラウザでは指の画面を再現できない');
    await table.open('name');
    expect(await page.locator(S.search).evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
    await table.cancel();
    expect(await page.locator('.excelike-page-size').evaluate((e) => parseFloat(getComputedStyle(e).fontSize)), '件数の選択').toBeGreaterThanOrEqual(16);
  });

  for (const fontSize of ['smallest', 'medium', 'largest'])
    test(`L15 短い見出しの列を境目のダブルクリックで合わせても、ろうとが下の段に落ちない（文字 ${fontSize}）`, async ({ open }) => {
      const { page, table } = await open();
      await table.mount((size) => ({ fontSize: size, fillWidth: false, data: [{ id: 1, 状態: '済', 済: true }], columns: ['id', '状態', '済'] }), fontSize);
      const height = () => page.locator('thead').evaluate((e) => e.getBoundingClientRect().height);
      const before = await height();
      for (const handle of await page.locator('.excelike-resize').all()) await handle.dblclick();
      expect(await height()).toBeCloseTo(before, 0);
      await page.locator('.excelike-sort').nth(1).click();
      await page.locator('.excelike-resize').nth(1).dblclick();
      expect(await height(), '並べ替えた列').toBeCloseTo(before, 0);
    });
});
