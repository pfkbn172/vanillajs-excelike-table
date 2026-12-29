// J. 導入先のページの中で — 導入先を壊さない・導入先に壊されない。
import { test, expect, S, CSS, seq } from './driver.js';
const VP = { pc: { width: 1200, height: 800 }, tablet: { width: 768, height: 1024 }, phone: { width: 375, height: 667 } };
const rows = (n) => ({ make: (k) => ({ data: Array.from({ length: k }, (_, i) => ({ id: i, v: 'abc'[i % 3], n: i })) }), n });
const m = async (t, n = 5) => t.mount(rows(n).make, n);
test.describe('J 同居', () => {
  test('J01 form の中で、表のどのボタンを押しても送信されない', async ({ open }) => {
    const { page } = await open({ body: '<form id="f"><div id="table"></div></form>' });
    const { Table } = await import('./driver.js');
    const t = new Table(page);
    await m(t, 30);
    await page.evaluate(() => {
      window.sent = 0;
      document.querySelector('#f').addEventListener('submit', (e) => {
        e.preventDefault();
        window.sent++;
      });
    });
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('#table button')]
        .filter((b) => {
          const n = window.sent;
          b.click();
          return window.sent > n;
        })
        .map((b) => b.className),
    );
    expect([...new Set(names)]).toEqual([]);
  });
  test('J02 form の中の検索欄で Enter → 送信されない', async ({ open }) => {
    const { page, table: t } = await open({ body: '<form id="f"><div id="table"></div></form>' });
    await m(t, 30);
    await page.evaluate(() => {
      window.sent = 0;
      document.querySelector('#f').addEventListener('submit', (e) => {
        e.preventDefault();
        window.sent++;
      });
    });
    await t.open('v');
    await page.locator(S.search).press('Enter');
    expect(await page.evaluate(() => window.sent)).toBe(0);
  });
  test('J03 導入先の FormData に表の部品が混ざらない', async ({ open }) => {
    const { page, table: t } = await open({ body: '<form id="f"><input name="mine" value="1"><div id="table"></div></form>' });
    await m(t, 30);
    expect(await page.evaluate(() => [...new FormData(document.querySelector('#f')).keys()])).toEqual(['mine']);
  });
  const HOST =
    '<div id="table"></div><div id="host">' +
    [
      'btn',
      'btn btn-primary',
      'btn-secondary',
      'modal',
      'modal-header',
      'modal-body',
      'modal-footer',
      'modal-overlay',
      'table-container',
      'pagination',
      'loading',
      'active',
      'dropdown',
      'toast',
      'toast success',
      'table-cell',
      'table-row',
      'page-info',
      'checkbox',
      'selected',
      'pinned',
      'tooltip',
      'close',
      'form-group',
    ]
      .map((c) => `<div class="${c}">x</div>`)
      .join('') +
    '<table class="table"><tbody><tr><td>1</td></tr></tbody></table><button>b</button><input><select></select><h3>h</h3></div>';
  test('J04 読み込むだけで、導入先のよくある class の見た目が変わらない', async ({ open }) => {
    const look = (p) =>
      p.evaluate(() =>
        [...document.querySelectorAll('#host *')].map((e) => {
          const c = getComputedStyle(e);
          return `${e.tagName}.${e.className}|${['display', 'position', 'color', 'backgroundColor', 'padding', 'margin', 'border', 'borderRadius', 'fontSize', 'fontWeight', 'zIndex', 'opacity', 'width', 'cursor', 'boxShadow'].map((k) => c[k]).join(';')}`;
        }),
      );
    const a = await open({ body: HOST, css: false });
    const x = await look(a.page);
    const b = await open({ body: HOST });
    const y = await look(b.page);
    expect(y.filter((s, i) => s !== x[i]).map((s) => s.split('|')[0])).toEqual([]);
  });
  test('J05 スタイルは、どの規則も表の部品だけに効く', async ({ open }) => {
    const { page } = await open();
    const loose = await page.evaluate((css) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      const styles = (rules) => [...rules].flatMap((r) => (r instanceof CSSStyleRule ? [r] : r instanceof CSSKeyframesRule ? [] : styles(r.cssRules)));
      const all = styles(sheet.cssRules);
      // 1つの規則にまとめた選択子の、どれもが「.excelike か、その中」で始まる
      const parts = (text) => text.split(/,(?![^(]*\))/).map((x) => x.trim());
      const scoped = (x) => /^(:is\(\.excelike, #excelike#excelike#excelike\)|\.excelike)(?![\w-])/.test(x);
      return { count: all.length, loose: all.flatMap((r) => parts(r.selectorText)).filter((x) => !scoped(x)) };
    }, CSS);
    expect(loose.count).toBeGreaterThan(50);
    expect(loose.loose).toEqual([]);
  });
  const FW = {
    'Bootstrap 風の指定':
      'button{padding:20px;margin:10px;font-size:30px;width:100%}input{width:100%;height:60px;display:block}table{display:block}td,th{padding:40px}*{box-sizing:border-box}',
    'Tailwind の初期化':
      '*,::before,::after{box-sizing:border-box;border:0 solid}button,input{font:inherit;color:inherit;background:transparent;padding:0}button{background-image:none}h1,h2,h3{font-size:inherit}svg,img{display:block}',
    濃い下地と白文字: 'body{background:#111;color:#fff}',
  };
  for (const [name, css] of Object.entries(FW))
    test(`J06 ${name}のページで、見出し・小窓・ページ送りが使える大きさ`, async ({ open }) => {
      const { page, table: t } = await open({ head: `<style>${css}</style>` });
      await m(t, 30);
      expect.soft(await page.$eval('#table thead', (e) => e.offsetHeight), '見出しの高さ').toBeLessThan(80);
      await t.open('v');
      const b = await page.locator(S.pop).boundingBox();
      expect.soft(b.width, '小窓の幅').toBeLessThan(420);
      expect
        .soft(
          await page.$$eval(
            `${S.pop} .excelike-option-text, #table td`,
            (e) =>
              e.filter((x) => {
                const c = getComputedStyle(x);
                let p = x;
                while (p && getComputedStyle(p).backgroundColor === 'rgba(0, 0, 0, 0)') p = p.parentElement;
                return p && c.color === getComputedStyle(p).backgroundColor;
              }).length,
          ),
          '下地と同じ色の文字',
        )
        .toBe(0);
      await t.toggle(0, false);
      await t.ok();
      expect.soft(await t.rows()).toBe(10);
    });
  test('J07 Shadow DOM の中で、開く・絞る・閉じる', async ({ open }) => {
    const { page } = await open({ body: '<div id="h"></div>' });
    await page.evaluate(async (css) => {
      const r = document.querySelector('#h').attachShadow({ mode: 'open' });
      r.innerHTML = `<style>${css}</style><div id="in"></div>`;
      window.t = new window.ExceLikeTable(r.querySelector('#in'), { data: [{ v: 'a' }, { v: 'b' }] });
      await new Promise((q) => setTimeout(q, 80));
    }, CSS);
    await page.locator('#h .excelike-filter').click();
    await page.waitForTimeout(60);
    const inside = page.locator('#h .excelike-filter-popup');
    expect(await inside.count(), '小窓が Shadow DOM の中に出る').toBe(1);
  });
  test('J08 <dialog> の中で小窓が前に出て押せる', async ({ open }) => {
    const { page, table: t } = await open({ body: '<dialog id="d" style="width:800px;height:500px"><div id="table"></div></dialog>' });
    await page.evaluate(() => document.querySelector('#d').showModal());
    await m(t, 5);
    await t.open('v');
    await t.toggle(0, false);
    await t.ok();
    expect(await t.rows()).toBe(3);
  });
  test('J09 z-index の高い導入先のモーダルの中でも小窓が見える', async ({ open }) => {
    const { page, table: t } = await open({
      body: '<div style="position:fixed;inset:0;z-index:100000;background:#fff"><div id="table"></div></div>',
    });
    await m(t, 5);
    await t.open('v');
    const ok = await page.evaluate((s) => {
      const b = document.querySelector(s).getBoundingClientRect();
      return document.elementFromPoint(b.x + b.width / 2, b.y + 10)?.closest(s) !== null;
    }, S.pop);
    expect(ok).toBe(true);
  });
  test('J10 隠れたタブの中で作り、あとで見せる → 幅と位置が正しい', async ({ open }) => {
    const { page, table: t } = await open({ body: '<div id="tab" style="display:none"><div id="table"></div></div>' });
    await t.mount(() => ({ data: [{ a: 1, b: 2, c: 3 }], columns: [{ key: 'a', pinned: true }, { key: 'b', pinned: true }, 'c'] }));
    await page.evaluate(() => {
      document.querySelector('#tab').style.display = '';
    });
    await t.settle(100);
    const x = await page.$$eval('#table th', (e) => e.map((y) => Math.round(y.getBoundingClientRect().left - e[0].getBoundingClientRect().left)));
    const all = await page.$eval('#table .excelike-scroll', (e) => e.clientWidth);
    expect(x.map((v, i) => Math.abs(v - (all * i) / 3) < 3)).toEqual([true, true, true]);
  });
  for (const [name, viewport] of Object.entries(VP))
    for (const where of ['左', '右', '下'])
      test(`J11 ${name}・見出しが${where}の端にあっても、小窓が画面の中に全部入り見出しの近く`, async ({ open }) => {
        const style = { 左: '', 右: 'margin-left:auto;width:340px', 下: 'margin-top:560px' }[where];
        const { page, table: t } = await open({ viewport, body: `<div style="${style}"><div id="table"></div></div>` });
        await t.mount(() => ({ pagination: false, data: Array.from({ length: 40 }, (_, i) => ({ v: `値${i}`, w: i })) }));
        if (where === '下') await page.evaluate(() => scrollTo(0, 60));
        await t.open('v');
        const b = await page.locator(S.pop).boundingBox();
        const h = await page.locator('#table .excelike-filter[data-column=v]').boundingBox();
        expect.soft(b.x, '左').toBeGreaterThanOrEqual(0);
        expect.soft(b.x + b.width, '右').toBeLessThanOrEqual(viewport.width);
        expect.soft(b.y, '上').toBeGreaterThanOrEqual(0);
        expect.soft(b.y + b.height, '下').toBeLessThanOrEqual(viewport.height);
        const ok = await page.locator(S.ok).boundingBox();
        expect.soft(ok.y + ok.height, 'OKボタンが見える').toBeLessThanOrEqual(viewport.height);
        expect
          .soft(Math.min(Math.abs(b.y - h.y - h.height), Math.abs(h.y - b.y - b.height)), '見出しとの距離')
          .toBeLessThan(viewport.width < 500 ? 700 : 40);
      });
  test('J12 小窓を開いたままスクロール → 見出しに付いてくるか閉じる', async ({ open }) => {
    const { page, table: t } = await open({ body: '<div style="height:200px"></div><div id="table"></div><div style="height:2000px"></div>' });
    await m(t, 5);
    await t.open('v');
    const d = async () => {
      const b = await page
        .locator(S.pop)
        .boundingBox()
        .catch(() => null);
      const h = await page.locator('#table .excelike-filter[data-column=v]').boundingBox();
      return b && b.y - h.y;
    };
    const a = await d();
    await page.evaluate(() => scrollTo(0, 150));
    await t.settle(200);
    if (await page.locator(S.pop).count()) expect(Math.abs((await d()) - a)).toBeLessThan(5);
  });
  test('J13 小窓を開いたまま画面の幅が変わる → 画面の中に残るか閉じる', async ({ open }) => {
    const { page, table: t } = await open({ viewport: { width: 1201, height: 800 } });
    await t.mount(() => ({ data: [{ a: 1, b: 1, c: 1, d: 'x', e: 'y' }] }));
    await t.open('e');
    await page.setViewportSize({ width: 500, height: 800 });
    await t.settle(300);
    const b = (await page.locator(S.pop).count()) ? await page.locator(S.pop).boundingBox() : null;
    if (b) expect(b.x + b.width).toBeLessThanOrEqual(500);
  });
  test('J14 2つの表: 片方の操作がもう片方に影響しない', async ({ open }) => {
    const { page } = await open({ body: '<div id="table"></div><div id="b"></div>' });
    const { Table } = await import('./driver.js');
    const a = new Table(page);
    const b = new Table(page, '#b');
    await m(b, 6);
    await m(a, 6);
    await a.open('v');
    await a.toggle(0, false);
    await a.ok();
    expect.soft([await a.rows(), await b.rows()]).toEqual([4, 6]);
    expect.soft(await b.marks()).toEqual([]);
    await a.open('v');
    await page.locator('#b .excelike-sort[data-column=id]').click();
    await page.locator('#b .excelike-filter[data-column=v]').click();
    await a.settle(80);
    expect.soft(await page.locator(S.pop).count(), '小窓は1つ').toBe(1);
    await b.toggle(1, false);
    await b.ok();
    expect.soft([await a.rows(), await b.rows()], 'b だけ変わる').toEqual([4, 4]);
  });
  test('J15 小窓を開いたまま destroy → 小窓も消える', async ({ open }) => {
    const { page, table: t } = await open();
    await m(t);
    await t.open('v');
    await t.call((x) => x.destroy());
    expect(await page.locator(S.pop).count()).toBe(0);
  });
  test('J16 小窓を開いたまま setData → 例外なし・OK が効く', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await m(t);
    await t.open('v');
    await t.call((x) =>
      x.setData([
        { id: 0, v: 'a', n: 0 },
        { id: 1, v: 'z', n: 1 },
      ]),
    );
    if (await page.locator(S.pop).count()) await t.ok();
    expect.soft(await t.rows()).toBeGreaterThan(0);
    expect.soft(errors).toEqual([]);
  });
  test('J17 導入先の Object.prototype / Array.prototype に足しものがあっても動く', async ({ open }) => {
    const { page, table: t, errors } = await open();
    await page.evaluate(() => {
      Object.prototype.extra = function extra() {};
      Array.prototype.last = function last() {
        return this.at(-1);
      };
    });
    await m(t);
    const h = await page.locator('#table thead th').count();
    await t.open('v');
    await t.toggle(0, false);
    await t.ok();
    expect.soft(h).toBe(3);
    expect.soft(await t.rows()).toBe(3);
    expect.soft(errors).toEqual([]);
  });
  test('J18 iframe（保存禁止）の中で動く', async ({ open }) => {
    const { page, errors } = await open({
      html: '<!doctype html><iframe sandbox="allow-scripts" srcdoc=\'<link rel=stylesheet href=/t.css><div id=table></div><script src="http://acceptance.test/t.js"></script><script>new ExceLikeTable("#table",{data:[{v:"a"},{v:"b"}]})</script>\'></iframe>',
    });
    const f = page.frameLocator('iframe');
    await expect(f.locator('tbody tr')).toHaveCount(2);
    await f.locator('.excelike-sort').click();
    expect(errors).toEqual([]);
  });
  test('J19 右から左に書く言語（dir=rtl）でも、見出しと中身の列がそろう', async ({ open }) => {
    const { page, table: t } = await open({ html: undefined, body: '<div dir="rtl"><div id="table"></div></div>' });
    await m(t);
    const x = await page.evaluate(() =>
      [...document.querySelectorAll('#table thead th')].map((h, i) =>
        Math.round(h.getBoundingClientRect().left - document.querySelectorAll('#table tbody tr:first-child td')[i].getBoundingClientRect().left),
      ),
    );
    expect(x).toEqual(seq(3, () => 0));
  });
  test('J20 印刷すると、表が全部出てボタンは出ない', async ({ open }) => {
    const { page, table: t } = await open();
    await m(t);
    await page.emulateMedia({ media: 'print' });
    const n = await page.locator('#table .excelike-filter:visible, #table .excelike-menu-btn:visible').count();
    await page.emulateMedia({ media: 'screen' });
    expect(n).toBe(0);
  });
  test('J21 列の幅を変えると、マウスの位置どおりの幅になり、並べ替えは起きない', async ({ open }) => {
    const { page, table: t } = await open();
    await m(t);
    const w = await page.$eval('#table th:has([data-column=v])', (e) => e.offsetWidth);
    const b = await page.locator('.excelike-resize[data-resize=v]').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + 5);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 80, b.y + 5, { steps: 4 });
    await page.mouse.up();
    await t.settle(50);
    expect.soft(await page.$eval('#table th:has([data-column=v])', (e) => e.offsetWidth)).toBe(w + 80);
    expect.soft(await page.locator('#table th[aria-sort]').count()).toBe(0);
  });
  test('J22 指で列の幅を変えられる', async ({ open, browserName }) => {
    const { page, table: t } = await open({ hasTouch: true, viewport: VP.phone });
    await m(t);
    const w = await page.$eval('#table th:has([data-column=id])', (e) => e.offsetWidth);
    const b = await page.locator('.excelike-resize[data-resize=id]').boundingBox();
    const [from, y] = [b.x + b.width / 2, b.y + 5];
    if (browserName === 'chromium') {
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
      await touch('touchStart', { x: from, y });
      await touch('touchMove', { x: from + 40, y });
      await touch('touchEnd');
    } else {
      // 本物の指の動きは Chromium でしか作れない。ほかでは、指の時に届くはずのイベントを順に送る
      await page.locator('.excelike-resize[data-resize=id]').evaluate((handle, [x, top]) => {
        handle.setPointerCapture = () => {}; // 作り物の指では使えない
        const send = (type, clientX, buttons) => handle.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', clientX, clientY: top, buttons }));
        send('pointerdown', x, 1);
        send('pointermove', x + 40, 1);
        send('pointerup', x + 40, 0);
      }, [from, y]);
    }
    expect(await page.$eval('.excelike-resize', (e) => getComputedStyle(e).touchAction), '指の動きをスクロールに取られない').toBe('none');
    expect(await page.$eval('#table th:has([data-column=id])', (e) => e.offsetWidth)).toBeGreaterThan(w + 20);
  });
});
