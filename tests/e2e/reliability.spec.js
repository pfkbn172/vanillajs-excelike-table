// R. 信頼性 — 遅い・届かない・後から来る・画面や言語が違う。R11 と R42 のほかは、直す前は失敗した。
// R50 から先は、二度目の独立点検で見つかったもの。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect, S } from './driver.js';

const VERSION2 = JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/version2.json', import.meta.url)), 'utf8'));
const ROWS = Array.from({ length: 30 }, (_, i) => ({ id: i, city: ['Tokyo', 'Osaka', 'Kyoto'][i % 3], price: i * 100 }));
const create = (page, options = '', rows = ROWS) =>
  page.evaluate(
    ([source, data]) => {
      window.t = new window.ExceLikeTable('#table', { data, tableId: 'r', ...(0, eval)(`({${source}})`) });
    },
    [options, rows],
  );
const state = (page, ...names) => page.evaluate((keys) => Object.fromEntries(Object.entries(window.t.getState()).filter(([key]) => keys.includes(key))), names);
/** 答えを、こちらが決めた時に返す保存先。window.calls に呼び出しが順に入る。 */
const useSlowAdapter = (page) =>
  page.evaluate(() => {
    window.calls = [];
    const call = (name) => (key, value) => new Promise((resolve, reject) => window.calls.push({ name, key, value, resolve, reject }));
    window.slow = { load: call('load'), save: call('save'), remove: call('remove') };
  });

test.describe('R 保存と復元', () => {
  test('R01 データが後から来る表（README の React の例）でも、設定が戻り、次の保存で消えない', async ({ open }) => {
    const { page, table: t, errors } = await open();
    const start = async () => {
      await page.evaluate((rows) => {
        window.t = new window.ExceLikeTable('#table', { tableId: 'r' });
        window.t.setData([]);
        setTimeout(() => window.t.setData(rows), 30);
      }, ROWS);
      await expect(page.locator('tbody tr')).toHaveCount(10);
    };
    await start();
    await page.evaluate(() => window.t.setState({ sort: { column: 'price', direction: 'desc' }, filters: { city: ['Osaka'] }, widths: { price: 222 } }));
    for (const round of [1, 2]) {
      await page.reload();
      await start();
      expect(await state(page, 'sort', 'filters', 'widths'), `${round}回目`).toEqual({ sort: { column: 'price', direction: 'desc' }, filters: { city: ['Osaka'] }, widths: { price: 222 } });
      expect((await t.ids())[0]).toBe(28);
      await page.evaluate(() => window.t.setFontSize('large'));
    }
    expect(errors).toEqual([]);
  });

  test('R02 読み込みを待つ間に変えたことと、保存してあったことの両方が残る', async ({ open }) => {
    const { page } = await open();
    await useSlowAdapter(page);
    await create(page, 'storageAdapter: window.slow');
    await page.evaluate(() => {
      window.t.applyTheme('ocean');
      window.t.setFontSize('large');
    });
    expect(await page.evaluate(() => window.calls.map(({ name }) => name)), '読み終わるまで保存しない').toEqual(['load']);
    await page.evaluate(() => {
      window.calls[0].resolve({ version: 3, theme: 'dark', filters: { city: { include: ['Osaka'] } } });
      return window.t.ready;
    });
    expect(await state(page, 'theme', 'filters', 'fontSize')).toEqual({ theme: 'ocean', filters: { city: ['Osaka'] }, fontSize: 'large' });
    expect(await page.evaluate(() => window.calls.slice(1).map(({ name, key, value }) => ({ name, key, value })))).toEqual([
      { name: 'save', key: 'excelike-table:r', value: { version: 3, theme: 'ocean', fontSize: 'large', filters: { city: { include: ['Osaka'] } } } },
    ]);
  });

  test('R03 読み込みに失敗したら、見えていない設定を上書きしない', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await useSlowAdapter(page);
    await create(page, 'storageAdapter: window.slow');
    await page.evaluate(() => {
      window.calls[0].reject(new Error('offline'));
      return window.t.ready;
    });
    await t.sort('price');
    expect(await page.locator('tbody tr').count(), '表は使える').toBe(10);
    expect(await page.evaluate(() => window.calls.map(({ name }) => name))).toEqual(['load']);
    expect(errors.length, '一度だけ知らせる').toBe(1);
    await page.evaluate(() => void window.t.saveSettings());
    expect(await page.evaluate(() => window.calls.at(-1).name), '導入先がはっきり頼めば保存する').toBe('save');
  });

  test('R04 読み込みの途中で「表示をリセット」→ 遅れて届いた設定は使わない', async ({ open }) => {
    const { page } = await open();
    await useSlowAdapter(page);
    await create(page, 'storageAdapter: window.slow');
    await page.evaluate(() => {
      void window.t.clearSettings();
      window.calls[0].resolve({ version: 3, theme: 'dark' });
      return window.t.ready;
    });
    expect(await state(page, 'theme')).toEqual({ theme: 'classic' });
    await expect(page.locator('tbody tr')).toHaveCount(10);
  });

  test('R05 版2.4.0 が保存した設定（本物の写し）で、同じ見た目から始まる', async ({ open }) => {
    const { page } = await open();
    await page.evaluate((saved) => {
      for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, JSON.stringify(value));
      const data = Array.from({ length: 30 }, (_, i) => ({ id: i, city: ['Tokyo', 'Osaka', 'Kyoto'][i % 3], price: i, day: '2026-01-05', memo: 'm' }));
      window.t = new window.ExceLikeTable('#table', { tableId: 'people', data });
    }, VERSION2);
    const { page: shown, rules, wrapText, ...restored } = await page.evaluate(() => window.t.getState());
    expect([shown, rules, wrapText]).toEqual([1, [], false]);
    expect(restored).toEqual({
      sort: { column: 'id', direction: 'asc' }, filters: { city: ['Tokyo', 'Osaka'] }, widths: { city: 222 }, pinned: ['id'], hidden: ['memo'],
      pageSize: 20, fontSize: 'large', cellPadding: 'wide', locale: 'ja', theme: 'ocean',
    });
  });

  test('R06 tableId の無い表は、同じ id でもページが違えば設定が混ざらない', async ({ open }) => {
    const { page } = await open();
    const start = () => page.evaluate((data) => { window.t = new window.ExceLikeTable('#table', { data }); }, ROWS);
    await start();
    await page.evaluate(() => window.t.applyTheme('dark'));
    await page.goto('http://acceptance.test/another');
    await start();
    expect(await state(page, 'theme')).toEqual({ theme: 'classic' });
    await page.goto('http://acceptance.test/');
    await start();
    expect(await state(page, 'theme')).toEqual({ theme: 'dark' });
  });

  test('R07 あとから列の絞り込みを止めたら、前に保存された絞り込みは戻らない', async ({ open }) => {
    const { page } = await open();
    await create(page);
    await page.evaluate(() => window.t.setState({ filters: { city: ['Osaka'], price: { min: 500 } }, sort: { column: 'city' } }));
    await page.reload();
    await create(page, "columns: ['id', { key: 'city', filterable: false, sortable: false }, 'price']");
    expect(await state(page, 'filters', 'sort')).toEqual({ filters: { price: { min: 500, blanks: false } }, sort: null });
  });

  test('R08 pagination.current は、後から来たデータにも効く', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, 'pagination: { current: 3 }', []);
    await page.evaluate((rows) => window.t.setData(rows), ROWS);
    expect((await t.ids())[0]).toBe(20);
  });
});

test.describe('R 操作', () => {
  test('R10 画面の後ろを指で押して窓を閉じても、後ろのページのボタンは押されない', async ({ open }) => {
    const { page, table: t } = await open({ body: '<button id="danger" style="position:fixed;inset:0;z-index:0">x</button><div id="table" style="position:relative;z-index:1;width:400px"></div>', hasTouch: true });
    await create(page);
    await page.evaluate(() => document.querySelector('#danger').addEventListener('click', () => { window.pressed = true; }));
    await t.call((table) => table.showColumnSettings());
    await page.touchscreen.tap(1150, 750);
    await expect(page.locator('dialog')).toHaveCount(0);
    expect(await page.evaluate(() => window.pressed)).toBeUndefined();
  });

  test('R11 窓の中で押し始めて外で離しても閉じない', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page);
    await t.call((table) => table.showColumnSettings());
    const title = await page.locator('.excelike-dialog-title').boundingBox();
    await page.mouse.move(title.x + 5, title.y + 5);
    await page.mouse.down();
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await expect(page.locator('dialog')).toHaveCount(1);
  });

  for (const mode of ['open', 'closed']) {
    test(`R12 Shadow DOM（${mode}）: 小窓の中を押しても閉じない・外を押すと閉じる・中のスクロールに付いてくる`, async ({ open }) => {
      const { page } = await open();
      await page.evaluate(([shadow, rows, css]) => {
        let root = document.querySelector('#table').attachShadow({ mode: shadow });
        // 二重の Shadow DOM（部品の中の部品）
        const inner = document.createElement('div');
        root.append(inner);
        root = inner.attachShadow({ mode: shadow });
        root.innerHTML = `<style>${css}</style><div id="scroll" style="height:300px;overflow:auto"><div style="height:80px"></div><div id="here"></div><div style="height:900px"></div></div>`;
        window.root = root;
        window.t = new window.ExceLikeTable(root.querySelector('#here'), { data: rows, tableId: 'shadow' });
      }, [mode, ROWS, readFileSync(fileURLToPath(new URL('../../dist/excelike-table.css', import.meta.url)), 'utf8')]);
      const spot = (selector) => page.evaluate((s) => { const box = window.root.querySelector(s).getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; }, selector);
      const isOpen = () => page.evaluate(() => Boolean(window.root.querySelector('.excelike-filter-popup')));
      await page.mouse.click(...await spot('.excelike-filter[data-column=city]'));
      await page.mouse.click(...await spot('.excelike-option:not(.is-all) input'));
      expect(await isOpen()).toBe(true);
      expect(await page.evaluate(() => window.root.querySelector('.excelike-option:not(.is-all) input').checked)).toBe(false);
      const [, before] = await spot('.excelike-filter-popup');
      await page.evaluate(() => { window.root.querySelector('#scroll').scrollTop = 60; });
      await expect.poll(async () => Math.round((await spot('.excelike-filter-popup'))[1] - before)).toBe(-60);
      await page.mouse.click(1190, 790);
      expect(await isOpen()).toBe(false);
    });
  }

  test('R13 列幅を動かしている途中でデータが入れ替わっても、手を離すまで続けられる', async ({ open }) => {
    const { page } = await open();
    await create(page);
    const box = await page.locator('[data-resize=city]').boundingBox();
    const width = () => page.locator('th[data-column=city]').evaluate((th) => th.offsetWidth);
    const start = await width();
    await page.mouse.move(box.x + 4, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + 64, box.y + 10);
    await page.evaluate((rows) => window.t.setData(rows), ROWS.slice(0, 5));
    expect(await width()).toBe(start + 60);
    await page.mouse.move(box.x + 84, box.y + 10);
    await page.mouse.up();
    expect(await width()).toBe(start + 80);
  });

  test('R14 行の中のボタンにいる時にデータが新しくなっても、同じ行のボタンにいる', async ({ open }) => {
    const { page } = await open();
    await create(page, "columns: ['id', window.ColumnHelpers.actions('', [{ key: 'edit', label: 'Edit' }, { key: 'delete', label: 'Delete' }])]");
    await page.locator('tr[data-row-key="3"] [data-action=delete]').focus();
    const focused = () => page.evaluate(() => { const { activeElement: active } = document; return [active.closest('tr')?.dataset.rowKey, active.dataset.action, active.className]; });
    await page.evaluate((rows) => window.t.setData(rows), ROWS.slice(2));
    expect(await focused()).toEqual(['3', 'delete', 'excelike-btn is-small']);
    await page.evaluate((rows) => window.t.setData(rows), ROWS.slice(5));
    expect(await focused(), '行が消えたら表にいる').toEqual([undefined, undefined, 'excelike-scroll']);
  });

  test('R14 render が同じ要素を返す時は、その要素にいる', async ({ open }) => {
    const { page } = await open();
    await create(page, "columns: ['id', { key: 'city', render: (_, row) => ((window.kept ??= {})[row.id] ??= Object.assign(document.createElement('div'), { tabIndex: -1, textContent: row.id })) }]");
    await page.evaluate(() => window.kept[3].focus());
    await page.evaluate((rows) => window.t.setData(rows), ROWS.slice(2));
    expect(await page.evaluate(() => document.activeElement === window.kept[3])).toBe(true);
  });

  test('R15 列の設定は、変えたことだけを知らせる・変えなければ何も起きない', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, 'onChange: (_, names) => (window.names ??= []).push(names)');
    await t.call((table) => table.showColumnSettings());
    await page.click(S.dialogOk);
    await t.call((table) => table.showColumnSettings());
    await page.locator('[data-pin=city]').check();
    await page.click(S.dialogOk);
    expect(await page.evaluate(() => window.names)).toEqual([['pinned']]);
  });

  test('R16 絞り込みの「範囲」を見ただけで OK → 何も変わらない', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, 'onChange: () => { window.changed = true; }');
    await t.open('price');
    await t.mode('range');
    await t.ok();
    expect(await page.evaluate(() => window.changed)).toBeUndefined();
  });

  test('R17 列の無い表で条件付き書式を開いても、押せるものが無いだけ', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await create(page, '', []);
    await t.call((table) => table.showConditionalFormatting());
    await expect(page.locator('[data-role=add]')).toBeDisabled();
    await expect(page.getByText('up to 100 rules')).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test.describe('R 値の一覧と検索', () => {
  const find = async (page, words) => {
    await page.fill(S.search, words);
    return page.$$eval(`${S.pop} [data-level=day], ${S.pop} [data-level=value]`, (rows) => rows.map((row) => row.querySelector('.excelike-option-text').textContent));
  };

  test('R20 日付は、いつもの書き方のどれでも見つかる', async ({ open }) => {
    const { page, table: t } = await open();
    const days = ['2025-01-05', '2026-01-05', '2026-01-15', '2026-02-05', '2026-11-05'];
    await create(page, '', days.map((day, id) => ({ id, day })));
    await t.open('day');
    for (const words of ['2026/1/5', '2026-01-05', '2026年1月5日', '２０２６／１／５']) expect(await find(page, words), words).toEqual(['5']);
    for (const words of ['1/5', '1月5日', '01/05']) expect(await find(page, words), words).toEqual(['5', '5']);
    for (const words of ['2026年1月', '2026/1', '2026/01/']) expect(await find(page, words), words).toEqual(['5', '15']);
    expect(await find(page, '2026')).toEqual(['5', '15', '5', '5']);
    expect(await find(page, '5日')).toHaveLength(4);
    expect(await find(page, '3/3')).toEqual([]);
  });

  test('R21 1,234 は 1234 でも 1,234 でも見つかる', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, "columns: [window.ColumnHelpers.number('n', 'N', { currency: '¥' })]", [1234, 5, 12345].map((n) => ({ n })));
    await t.open('n');
    expect(await find(page, '1234')).toEqual(['¥1,234', '¥12,345']);
    expect(await find(page, '1,234')).toEqual(['¥1,234', '¥12,345']);
    expect(await find(page, '¥5')).toEqual(['¥5']);
  });

  test('R22 見た目が同じ値は1つの候補・空の配列と読めない日付は空白', async ({ open }) => {
    const { page, table: t } = await open();
    await page.evaluate(() => {
      const data = [1.2341, 1.2342, 2].map((n, id) => ({ id, n, tags: id ? [] : ['a'], at: id ? new Date(NaN) : new Date(2026, 0, 5) }));
      window.t = new window.ExceLikeTable('#table', { data, columns: ['id', { key: 'n', format: (value) => value.toFixed(2) }, 'tags', 'at'] });
    });
    const labels = async (column) => {
      await t.open(column);
      return (await t.options()).map(({ label, count }) => label + count);
    };
    expect(await labels('n')).toEqual(['1.23(2)', '2.00(1)']);
    await t.toggle(0, false);
    await t.ok();
    expect(await t.ids()).toEqual([2]);
    await t.call((table) => table.clearFilters());
    expect(await labels('tags')).toEqual(['a(1)', '(Blank)(2)']);
    await t.cancel();
    expect((await labels('at')).at(-1)).toBe('(Blank)(2)');
  });

  test('R23 検索の結果を、今の絞り込みに足す・今の絞り込みから外す（Excel と同じ）', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, 'pagination: false');
    const cities = async () => [...new Set(await t.col('city'))].sort();
    await t.call((table) => table.setFilters({ city: ['Tokyo'] }));
    await t.open('city');
    await expect(page.locator('[data-role=add-results]')).toBeHidden();
    await page.fill(S.search, 'osa');
    await page.locator('[data-role=add-results]').check();
    await expect(page.locator('[data-role=result]')).toHaveText('20 of 30 rows');
    await t.ok();
    expect(await cities()).toEqual(['Osaka', 'Tokyo']);
    await t.open('city');
    await page.fill(S.search, 'tok');
    await t.all(false);
    await expect(page.locator(S.ok)).toBeDisabled();
    await page.locator('[data-role=add-results]').check();
    await t.ok();
    expect(await cities()).toEqual(['Osaka']);
    await t.open('city');
    await page.fill(S.search, 'kyo');
    await t.ok();
    expect(await cities(), '印を付けなければ、見つかったものだけ').toEqual(['Kyoto', 'Tokyo']);
  });

  test('R24 小数点がコンマの国で「1,5」は 1.5', async ({ open }) => {
    const { page, table: t } = await open({ locale: 'de-DE' });
    await create(page, '', [1, 1.5, 2, 15].map((n, id) => ({ id, n })));
    await t.open('n');
    await t.mode('range');
    await page.fill(S.min, '1,5');
    await page.fill(S.max, '1.234,5');
    await t.ok();
    expect(await t.ids()).toEqual([1, 2, 3]);
    await t.open('n');
    await expect(page.locator(S.min)).toHaveValue('1,5');
    await t.cancel();
    await t.call((table) => table.showConditionalFormatting());
    await page.click('[data-role=add]');
    await page.selectOption('[data-role=column]', 'n');
    await page.fill('[data-role=value]', '1,5');
    await page.click('[data-dialog=rule] .is-primary');
    await expect(page.locator('.excelike-rule')).toContainText('1,5');
    expect(await t.call((table) => table.getRules()[0].value)).toBe('1.5');
  });
});

test.describe('R 見た目', () => {
  test('R30 右から左に書くページ: 固定した列は右に残り、つまみは列の左端にある', async ({ open }) => {
    const { page } = await open({ body: '<div id="table" dir="rtl" style="width:500px"></div>' });
    await create(page, "columns: [{ key: 'id', pinned: true, width: 100 }, { key: 'city', width: 300 }, { key: 'price', width: 300 }]");
    const at = (selector) => page.locator(selector).first().evaluate((element) => { const { left, right } = element.getBoundingClientRect(); return { left: Math.round(left), right: Math.round(right) }; });
    const before = await at('th[data-column=id]');
    await page.evaluate(() => { document.querySelector('.excelike-scroll').scrollLeft = -150; });
    expect(await at('th[data-column=id]')).toEqual(before);
    expect(await at('td[data-column=id]')).toEqual(before);
    const [head, handle] = [await at('th[data-column=id]'), await page.locator('[data-resize=id]').boundingBox()];
    expect(Math.round(handle.x) - head.left).toBeLessThanOrEqual(2);
    await page.mouse.move(handle.x + 3, handle.y + 5);
    await page.mouse.down();
    await page.mouse.move(handle.x - 37, handle.y + 5);
    await page.mouse.up();
    const after = await at('th[data-column=id]');
    expect(after.right - after.left).toBe(140);
  });

  test('R31 印刷では、画面で広げた列も紙の幅に収まる', async ({ open }) => {
    const { page } = await open({ viewport: { width: 700, height: 900 } });
    await create(page);
    await page.evaluate(() => window.t.setState({ widths: { id: 400, city: 700, price: 600 } }));
    await page.emulateMedia({ media: 'print' });
    expect(await page.evaluate(() => document.querySelector('.excelike-table').getBoundingClientRect().width <= document.querySelector('#table').clientWidth + 1)).toBe(true);
    await page.emulateMedia({ media: null });
  });

  test('R32 状態の札の文字は、背景がどんな書き方の色でも読める', async ({ open }) => {
    const { page } = await open({ head: '<style>:root{--dark:#003300}</style>' });
    const colors = { hex: '#000080', name: 'yellow', variable: 'var(--dark)', fallback: 'var(--none, #111111)', modern: 'oklch(0.2 0.1 250)', wrong: 'nocolour' };
    await page.evaluate((c) => {
      window.t = new window.ExceLikeTable('#table', { data: Object.keys(c).map((state) => ({ state })), columns: [window.ColumnHelpers.status('state', 'State', c)] });
    }, colors);
    const [light, dark] = ['rgb(255, 255, 255)', 'rgb(31, 31, 31)'];
    const seen = await page.$$eval('.excelike-status', (e) => Object.fromEntries(e.map((x) => [x.textContent, getComputedStyle(x).color])));
    const cell = await page.locator('td').first().evaluate((td) => getComputedStyle(td).color);
    expect(seen).toEqual({ hex: light, name: dark, variable: light, fallback: light, modern: light, wrong: cell });
  });

  test('R33 言語の書き方が違っても動く（ja-JP・en_US）', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await create(page, 'i18nMessages: { fr_FR: { "filter.ok": "Appliquer" }, "x y": { "filter.ok": "X" } }', [{ id: 1, day: '2026-01-05' }]);
    for (const [locale, known] of [['ja-JP', 'ja'], ['en_US', 'en'], ['fr_FR', 'fr_FR'], ['x y', 'x y']]) {
      await page.evaluate((name) => window.t.setState({ locale: name }), locale);
      expect(await state(page, 'locale')).toEqual({ locale: known });
      await t.open('day');
      await t.cancel();
    }
    expect(await page.evaluate(() => { try { window.t.setState({ locale: 'xx' }); return ''; } catch (error) { return error.message; } })).toContain('no texts for the language "xx"');
    expect(errors).toEqual([]);
  });

  test('R34 ボタンの列は CSV に出ない', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, "columns: ['id', window.ColumnHelpers.actions('Actions', [{ key: 'edit', label: 'Edit' }])]", [{ id: 1 }]);
    expect(await t.call((table) => table.exportCSV({ download: false }))).toBe('id\r\n1');
  });
});

test.describe('R 指定の間違い', () => {
  const attempt = (page, options, rows) => create(page, options, rows).then(() => '', (error) => error.message);

  test('R40 動かない指定は、何が違うかを書いた例外', async ({ open }) => {
    const { page } = await open();
    for (const [options, message] of [
      ["menu: 'csv'", 'menu must be true, false or an array of items (got "csv")'],
      ['pagination: 20', 'pagination must be false or an object such as { pageSize: 20 } (got 20)'],
      ['pagination: { pageSizes: 10 }', 'pagination.pageSizes must be an array'],
      ["columns: [{ key: 'id', width: 'auto' }]", 'column "id": width must be a number of px (got "auto")'],
      ["rules: [{ column: 'id', value: 1, format: { backgroundColor: 'red' } }]", 'the colours of a rule are written as #rrggbb (got "red")'],
      ['data: [[1, 2], [3, 4]]', 'data must be an array of objects (got [1,2] in it)'],
    ]) expect(await attempt(page, options), options).toContain(message);
  });

  test('R41 書き間違いらしい名前は、画面を止めずに一度だけ知らせる', async ({ open }) => {
    const { page, errors } = await open();
    const all = `pagesize: 5, pagination: { size: 5 }, columns: ['id', { key: 'city', sortble: false }, 'prise'],
      sort: { column: 'name' }, filters: { town: ['x'] }, i18nMessages: { 'filter.okay': 'x' }`;
    await create(page, all);
    await create(page, all);
    await page.waitForTimeout(20);
    const hints = ['the option "pagesize"', 'the pagination option "size"', 'column "city": "sortble"', 'no text "filter.okay"', 'sort: there is no column "name"', 'filters: there is no column "town". The columns are id, city, prise', 'column "prise": no row has a value'];
    for (const hint of hints) expect(errors.filter((text) => text.includes(hint)), hint).toHaveLength(1);
    expect(errors).toHaveLength(hints.length);
  });

  test('R42 正しい使い方では何も言わない（列とデータを順に入れ替える・後から列を足す）', async ({ open }) => {
    const { page, errors } = await open();
    await create(page, "columns: ['id', 'city']");
    await page.evaluate(() => {
      window.t.setColumns(['a']);
      window.t.setData([{ a: 1 }]);
      window.t.setData([]);
      window.t.sort('a');
    });
    await page.waitForTimeout(20);
    expect(errors).toEqual([]);
  });
});

test.describe('R 二度目の点検', () => {
  /** 頼んだ順に少し遅れて答える保存先。window.store が中身、window.sent が送られた順。 */
  const useStore = (page, saved = null) =>
    page.evaluate((initial) => {
      Object.assign(window, { store: initial, sent: [], isOffline: false });
      const later = (answer) => new Promise((resolve) => setTimeout(() => resolve(answer()), 20));
      window.adapter = {
        load: () => (window.isOffline ? Promise.reject(new Error('offline')) : later(() => window.store)),
        save: (key, value) => later(() => { window.sent.push(value); window.store = value; }),
        remove: () => later(() => { window.store = null; }),
      };
    }, saved);
  const quiet = (page) => page.waitForTimeout(150);

  test('R50 保存の途中と直後に変えても、最後の設定が最後に残る', async ({ open }) => {
    const { page } = await open();
    await useStore(page);
    await create(page, 'storageAdapter: window.adapter');
    await page.evaluate(async () => {
      await window.t.ready;
      const first = window.t.saveSettings();
      window.t.applyTheme('dark');
      await first;
      window.t.setFontSize('large');
    });
    await quiet(page);
    expect(await page.evaluate(() => window.store)).toMatchObject({ theme: 'dark', fontSize: 'large' });
  });

  test('R51 読み込みに失敗 → 読み直している間に並べ替え → 前の設定も、いまの並べ替えも残る', async ({ open }) => {
    const { page } = await open();
    await useStore(page, { version: 3, theme: 'dark', pageSize: 20 });
    await page.evaluate(() => { window.isOffline = true; });
    await create(page, 'storageAdapter: window.adapter');
    await page.evaluate(async () => {
      await window.t.ready;
      window.isOffline = false;
      const loaded = window.t.loadSettings();
      window.t.sort('price', 'desc');
      await loaded;
    });
    await quiet(page);
    const all = { theme: 'dark', pageSize: 20, sort: { column: 'price', direction: 'desc' } };
    expect(await state(page, 'theme', 'pageSize', 'sort')).toEqual(all);
    expect(await page.evaluate(() => window.store)).toEqual({ version: 3, ...all });
  });

  test('R52 読み込みに失敗しても、リセットするか自分で保存すれば、自動の保存が戻る', async ({ open }) => {
    for (const method of ['clearSettings', 'saveSettings']) {
      const { page } = await open();
      await useStore(page, { version: 3, theme: 'dark' });
      await page.evaluate(() => { window.isOffline = true; });
      await create(page, 'storageAdapter: window.adapter');
      await page.evaluate(async (name) => {
        await window.t.ready;
        await window.t[name]();
        window.t.applyTheme('ocean');
      }, method);
      await quiet(page);
      expect(await page.evaluate(() => window.store?.theme), method).toBe('ocean');
    }
  });

  test('R53 規則は、Enter を続けて押すだけで一番下まで下げられ、一番上まで戻せる', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, `rules: ['a', 'b', 'c', 'd'].map((id) => ({ id, column: 'city', value: id, format: { bold: true } }))`);
    await t.call((table) => table.showConditionalFormatting());
    const order = () => t.call((table) => table.getRules().map(({ id }) => id).join(''));
    await page.locator('[data-rule=a] [data-role=down]').focus();
    for (const expected of ['bacd', 'bcad', 'bcda']) {
      await page.keyboard.press('Enter');
      expect(await order()).toBe(expected);
    }
    expect(await page.evaluate(() => [document.activeElement.closest('[data-rule]').dataset.rule, document.activeElement.dataset.role])).toEqual(['a', 'up']);
    for (const expected of ['bcad', 'bacd', 'abcd']) {
      await page.locator('[data-rule=a] [data-role=up]').focus();
      await page.keyboard.press('Enter');
      expect(await order()).toBe(expected);
    }
  });

  test('R54 id の無い行のボタンにいる時にデータが新しくなっても、別の行のボタンには移らない', async ({ open }) => {
    const { page } = await open();
    const rows = [1, 2, 3].map((n) => ({ n }));
    await create(page, "columns: ['n', window.ColumnHelpers.actions('', [{ key: 'delete', label: 'Delete' }])]", rows);
    await page.locator('[data-action=delete]').nth(2).focus();
    await page.evaluate((data) => window.t.setData(data), rows);
    expect(await page.evaluate(() => document.activeElement.className)).toBe('excelike-scroll');
  });

  test('R55 導入先が決めた絞り込み（人が変えられない列）は、「すべての絞り込みを解除」でも残る', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, "columns: ['id', { key: 'city', filterable: false }, 'price'], filters: { city: ['Osaka'] }");
    await page.click(S.menu);
    await expect(page.locator('[data-action=clearFilters]'), '人が付けたものは無い').toBeDisabled();
    await page.keyboard.press('Escape');
    await t.call((table) => table.setFilters({ ...table.getFilters(), price: { min: 1000 } }));
    await t.menu('clearFilters');
    expect(await t.call((table) => table.getFilters())).toEqual({ city: ['Osaka'] });
  });

  test('R56 幅を変えられない列も、ほかの列を動かして開き直した時に同じ幅', async ({ open }) => {
    const { page } = await open();
    const columns = "columns: ['id', 'city', { key: 'price', resizable: false }]";
    const widths = () => page.$$eval('th', (heads) => heads.map((th) => Math.round(th.getBoundingClientRect().width)));
    await create(page, columns);
    await page.focus('[data-resize=city]');
    await page.keyboard.press('ArrowRight');
    const before = await widths();
    await page.reload();
    await create(page, columns);
    expect(await widths()).toEqual(before);
  });

  test('R57 マイナスや数字の書き方が違う国でも、つまみが入れた値を自分で読める', async ({ open }) => {
    for (const locale of ['sv-SE', 'ar-EG', 'fa-IR']) {
      const { page, table: t } = await open({ locale });
      await create(page, '', [-5, -3, 0, 4].map((n, id) => ({ id, n })));
      await t.open('n');
      await t.mode('range');
      await page.focus('[data-slider=min]');
      await page.keyboard.press('ArrowRight');
      await expect(page.locator(`${S.pop} .excelike-error`), locale).toHaveText('');
      await t.ok();
      expect(await t.call((table) => table.getFilters()), locale).toEqual({ n: { min: -4, blanks: false } });
    }
  });

  test('R58 日付の列の「未定A」は、一覧でもそのままの文字', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, '', ['2026-01-05', '2026-01-06', '2026-02-01', 'TBD', '未定A'].map((day, id) => ({ id, day })));
    await t.open('day');
    expect((await t.options()).map(({ label }) => label)).toEqual(expect.arrayContaining(['TBD', '未定A']));
  });

  test('R59 いまのデータに無い値も、選び直して OK した時にもとの形のまま', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, "filters: { city: ['Tokyo', 'Nagoya'], n: [1, 5] }", [1, 2, 3].map((n) => ({ id: n, city: ['Tokyo', 'Kyoto', 'Kobe'][n - 1], n })));
    for (const key of ['city', 'n']) {
      await page.evaluate((name) => window.t.setFilters({ [name]: window.t.getFilters()[name] ?? { city: ['Tokyo', 'Nagoya'], n: [1, 5] }[name] }), key);
      await t.open(key);
      await t.toggle(1, true);
      await t.ok();
      expect((await t.call((table) => table.getFilters()))[key]).toEqual(expect.arrayContaining(key === 'n' ? [1, 5, 2] : ['Tokyo', 'Nagoya']));
    }
  });

  test('R60 「すべて表示」は、人が変えられない列には手を付けない', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, "columns: ['id', { key: 'city', hidden: true }, { key: 'price', hidden: true, hideable: false }]");
    await t.call((table) => table.showColumnSettings());
    await page.click('[data-role=show-all]');
    await expect(page.locator('[data-role=show-all]')).toBeDisabled();
    await page.click(S.dialogOk);
    expect(await state(page, 'hidden')).toEqual({ hidden: ['price'] });
  });

  test('R61 finally の無い（jQuery のような）答えを返す保存先も使える', async ({ open }) => {
    const { page, errors } = await open();
    await page.evaluate(() => {
      const only = (promise) => ({ then: (next, failed) => only(promise.then(next, failed)) });
      const answer = (value) => only(Promise.resolve(value));
      window.adapter = { load: () => answer({ version: 3, theme: 'dark' }), save: () => answer(true), remove: () => answer(true) };
    });
    await create(page, 'storageAdapter: window.adapter');
    await page.evaluate(() => window.t.ready);
    expect(await state(page, 'theme')).toEqual({ theme: 'dark' });
    expect(await page.evaluate(() => window.t.saveSettings())).toBe(true);
    expect(errors).toEqual([]);
  });

  test('R62 設定が遅れて届いても、はじめに頼まれたページから始まる', async ({ open }) => {
    const { page } = await open();
    await useStore(page, { version: 3, pageSize: 10 });
    await create(page, 'storageAdapter: window.adapter, pagination: { pageSize: 50, current: 3 }');
    await page.evaluate(() => window.t.ready);
    expect(await state(page, 'page', 'pageSize')).toEqual({ page: 3, pageSize: 10 });
  });

  test('R63 表から無くなった列の規則も、開いて直せる', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await create(page);
    await t.call((table) => table.setRules([{ column: 'gone', value: 'a', format: { bold: true } }]));
    errors.length = 0;
    await t.call((table) => table.showConditionalFormatting());
    await page.click('[data-role=edit]');
    await expect(page.locator('[data-role=column]')).toHaveValue('gone');
    await page.fill('[data-role=value]', 'b');
    await page.click('[data-dialog=rule] .is-primary');
    expect(await t.call((table) => table.getRules().map(({ column, value }) => [column, value]))).toEqual([['gone', 'b']]);
    expect(errors).toEqual([]);
  });

  test('R64 別々の Shadow DOM にある同じ id の入れ物は、設定が混ざらない', async ({ open }) => {
    const { page } = await open();
    const themes = () => page.evaluate(() => {
      window.tables = [0, 1].map(() => {
        const host = document.body.appendChild(document.createElement('div'));
        host.attachShadow({ mode: 'open' }).innerHTML = '<div id="grid"></div>';
        return new window.ExceLikeTable(host.shadowRoot.firstChild, { data: [{ id: 1 }] });
      });
      const found = window.tables.map((table) => table.getState().theme);
      window.tables[0].applyTheme('dark');
      return found;
    });
    expect(await themes()).toEqual(['classic', 'classic']);
    await page.reload();
    expect(await themes()).toEqual(['dark', 'classic']);
  });

  test('R65 slot に入れた表の小窓も、まわりのスクロールに付いてくる', async ({ open }) => {
    const { page, table: t } = await open();
    await page.evaluate((rows) => {
      const host = document.body.appendChild(document.createElement('div'));
      host.attachShadow({ mode: 'open' }).innerHTML = '<div style="height:300px;overflow:auto"><slot></slot><div style="height:2000px"></div></div>';
      window.host = host;
      window.t = new window.ExceLikeTable(host.appendChild(document.createElement('div')), { data: rows });
    }, ROWS);
    await page.click('.excelike-filter[data-column=city]');
    const gap = () => page.evaluate((pop) => Math.round(document.querySelector(pop).getBoundingClientRect().top - document.querySelector('th[data-column=city]').getBoundingClientRect().bottom), S.pop);
    const before = await gap();
    await page.evaluate(() => { window.host.shadowRoot.firstChild.scrollTop = 15; });
    await t.settle(60);
    expect(await gap()).toBe(before);
    await page.click('th[data-column=price] .excelike-sort');
    await expect(page.locator(S.pop)).toBeHidden();
  });

  test('R66 規則の日付は、日付の欄で選ぶ（「1/5」を別の年にしない）', async ({ open }) => {
    const { page, table: t } = await open();
    await create(page, "rules: [{ column: 'day', value: '2026/1/5', format: { bold: true } }]", ['2026-01-05', '2026-02-01'].map((day, id) => ({ id, day })));
    await t.call((table) => table.showConditionalFormatting());
    await page.click('[data-role=edit]');
    const value = page.locator('[data-role=value]');
    await expect(value).toHaveAttribute('type', 'date');
    await expect(value).toHaveValue('2026-01-05');
    await value.fill('2026-02-01');
    await page.selectOption('[data-role=operator]', 'contains');
    await expect(value).toHaveAttribute('type', 'text');
    await expect(value).toHaveValue('2026-02-01');
    await page.selectOption('[data-role=operator]', 'equals');
    await page.click('[data-dialog=rule] .is-primary');
    expect(await page.$$eval('td[data-column=day]', (cells) => cells.map((td) => td.style.fontWeight))).toEqual(['', 'bold']);
  });

  test('R67 小数点がコンマの国で、候補の検索「1,5」は 1.5・「0.125」は 0.125', async ({ open }) => {
    const { page, table: t } = await open({ locale: 'de-DE' });
    await create(page, '', [1.5, 15, 215, 0.125].map((n, id) => ({ id, n })));
    await t.open('n');
    await page.fill(S.search, '1,5');
    expect((await t.options()).map(({ label }) => label)).toEqual(['1.5']);
    await page.fill(S.search, '0.125');
    expect((await t.options()).map(({ label }) => label)).toEqual(['0.125']);
  });

  test('R68 とても大きい整数（BigInt）や NaN で絞っていても、設定は保存される', async ({ open }) => {
    const { page, errors } = await open();
    const make = () => page.evaluate(() => { window.t = new window.ExceLikeTable('#table', { tableId: 'r', data: [{ id: 1, a: 1n, b: 1 }, { id: 2, a: 2n, b: NaN }, { id: 3, a: 2n, b: null }] }); });
    await make();
    await page.evaluate(() => window.t.setState({ filters: { a: [2n], b: [NaN] }, theme: 'dark' }));
    await page.reload();
    await make();
    expect(await state(page, 'theme')).toEqual({ theme: 'dark' });
    expect(await page.evaluate(() => window.t.getFilteredData().map(({ id }) => id))).toEqual([2]);
    expect(errors).toEqual([]);
  });

  test('R69 札の色は、変数の中の変数や rgb() でも文字が読める', async ({ open }) => {
    const { page } = await open({ head: '<style>:root{--navy:#102040}</style>' });
    await page.evaluate(() => {
      const colors = { a: 'var(--none, var(--navy))', b: 'var(--none, rgb(16, 32, 64))', c: 'var(--navy)' };
      window.t = new window.ExceLikeTable('#table', { data: Object.keys(colors).map((state) => ({ state })), columns: [window.ColumnHelpers.status('state', 'State', colors)] });
    });
    expect(await page.$$eval('.excelike-status', (labels) => labels.map((label) => getComputedStyle(label).color))).toEqual(Array(3).fill('rgb(255, 255, 255)'));
  });

  test('R70 印刷では、固定した列も流れの中に置く', async ({ open }) => {
    const { page } = await open();
    await create(page, "columns: [{ key: 'id', pinned: true }, { key: 'city', pinned: true }, 'price']");
    await page.emulateMedia({ media: 'print' });
    expect(new Set(await page.$$eval('th, td', (cells) => cells.map((cell) => getComputedStyle(cell).position)))).toEqual(new Set(['static']));
    await page.emulateMedia({ media: null });
  });

  test('R71 文言の無い言語をはじめに指定したら、英語で出して、そう知らせる', async ({ open }) => {
    const { page, errors } = await open();
    await create(page, "locale: 'fr'");
    expect(await state(page, 'locale')).toEqual({ locale: 'en' });
    expect(errors).toEqual([expect.stringContaining('there are no texts for "fr"')]);
  });
});
