// 説明書 — 書いてあるとおりに動くか。オプションやメソッドを足して説明書に書き忘れると、ここで分かる。
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect } from './driver.js';

const at = (name) => fileURLToPath(new URL(`../../${name}`, import.meta.url));
const read = (name) => readFileSync(at(name), 'utf8');
const TYPES = read('types/excelike-table.d.ts');
const blocks = (text, language) => [...text.matchAll(new RegExp(`^\`\`\`${language}\\n([\\s\\S]*?)^\`\`\``, 'gm'))].map((match) => match[1]);
/** 型定義の「name { … }」の中にある名前。 */
const membersOf = (name) => {
  const body = TYPES.slice(TYPES.indexOf(`${name}`)).split('\n}')[0];
  return [...body.matchAll(/^ {2}(?:readonly )?(\w+)[?(:]/gm)].map((match) => match[1]).filter((member) => member !== 'constructor' && member !== 'size');
};
/** 配布するファイルを、CDN と同じ名前で配る。 */
const serve = async ({ ctx, page }, html, name = 'doc.html') => {
  await ctx.route(/dist\/|\/examples\//, (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*?(dist|examples)\//, '$1/');
    if (path === `examples/${name}`) return route.fulfill({ contentType: 'text/html', body: html });
    return route.fulfill({ contentType: { js: 'text/javascript', css: 'text/css' }[path.split('.').pop()], body: read(path) });
  });
  await page.goto(`http://acceptance.test/examples/${name}`);
};

test.describe('説明書', () => {
  for (const file of ['README.md', 'README.ja.md']) {
    const text = read(file);

    test(`Z01 ${file}: CDN の例をそのまま貼ると表が出る`, async ({ open }) => {
      const it = await open({ body: '' });
      await serve(it, `<!doctype html><meta charset="utf-8">${blocks(text, 'html').find((code) => code.includes('cdn')).replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/vanillajs-excelike-table@3\//g, '/')}`);
      await expect(it.page.locator('#table tbody tr')).toHaveCount(2);
      expect(it.errors).toEqual([]);
    });

    test(`Z02 ${file}: import の例が動く`, async ({ open }) => {
      const it = await open({ body: '' });
      const code = blocks(text, 'js')[0].replace("'vanillajs-excelike-table'", "'/dist/excelike-table.js'").replace(/import '.*styles';/, '');
      await serve(it, `<!doctype html><meta charset="utf-8"><div id="table"></div><script type="module">${code}</script>`);
      await expect(it.page.locator('#table tbody tr')).toHaveCount(2);
      expect(it.errors).toEqual([]);
    });

    test(`Z03 ${file}: 絞り込み・条件付き書式・列・保存先の例が例外にならない`, async ({ open }) => {
      const { page, errors } = await open();
      const run = blocks(text, 'js').slice(1).map((code) => code.replace(/^import .*$/gm, '')).filter((code) => !/^render:/.test(code));
      expect(run.length).toBeGreaterThan(5);
      for (const code of run) {
        await page.evaluate((source) => {
          document.querySelector('#table').innerHTML = '';
          const data = [{ id: 1, name: 'A', city: 'Tokyo', price: 5, joined: '2026-04-01', state: 'Active', stock: 3 }];
          const table = new window.ExceLikeTable('#table', { data });
          const [exportButton, columnsButton] = [document.createElement('button'), document.createElement('button')];
          const made = /new ExceLikeTable/.test(source) ? '{' : '';
          return new Function('data', 'table', 'exportButton', 'columnsButton', 'edit', 'ExceLikeTable', 'ColumnHelpers', 'fetch', `${made}${source}${made && '}'}`)(
            data, table, exportButton, columnsButton, () => {}, window.ExceLikeTable, window.ColumnHelpers, async () => ({ ok: false, status: 404 }),
          );
        }, code);
      }
      expect(errors).toEqual([]);
    });

    test(`Z03 ${file}: TypeScript の例は、型の検査（npm run test:types）に入っている`, () => {
      const checked = read(`tests/types/${file.replace('README', 'readme').replace('.md', '.ts')}`);
      for (const code of blocks(text, 'ts')) expect(checked).toContain(code);
    });

    test(`Z04 ${file}: すべてのオプション・列の項目・メソッドが書いてある`, () => {
      const wanted = [...membersOf('interface Options'), ...membersOf('interface Column'), ...membersOf('interface Pagination'), ...membersOf('interface ExportCSVOptions'), ...membersOf('interface TableState'), ...membersOf('declare class ExceLikeTable')];
      expect(wanted.length).toBeGreaterThan(80);
      expect([...new Set(wanted)].filter((name) => !new RegExp(`\\b${name}\\b`).test(text))).toEqual([]);
    });

    test(`Z05 ${file}: リンク先と画像がある`, () => {
      const links = [...text.matchAll(/\]\((?!https?:)([^)#]+)?(#[^)]+)?\)/g)];
      const slug = (heading) => heading.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').replace(/ /g, '-');
      const headings = [...text.matchAll(/^#+ (.+)$/gm)].map((match) => `#${slug(match[1])}`);
      for (const [, path, hash] of links) {
        if (path) expect(() => readFileSync(at(path)), path).not.toThrow();
        else expect(headings).toContain(hash);
      }
    });
  }

  test('Z06 型にあるメソッドが実物にあり、実物の公開メソッドが型にある', async ({ open }) => {
    const { page } = await open();
    const real = await page.evaluate(() => Object.getOwnPropertyNames(window.ExceLikeTable.prototype).filter((name) => name !== 'constructor'));
    expect(real.sort()).toEqual(membersOf('declare class ExceLikeTable').filter((name) => name !== 'ready').sort());
  });

  test('Z07 スタイル入りの1ファイル版は、<link> なしで見た目が付く', async ({ open }) => {
    const it = await open({ body: '' });
    await serve(it, '<!doctype html><div id="table"></div><script src="/dist/excelike-table.bundle.min.js"></script><script>new ExceLikeTable("#table",{data:[{a:1}]})</script>');
    await expect(it.page.locator('.excelike-table')).toHaveCSS('table-layout', 'fixed');
    await expect(it.page.locator('.excelike-icon').first()).toBeVisible();
  });

  test('Z08 見本のページが全部動く', async ({ open }) => {
    const it = await open({ body: '' });
    await serve(it, read('examples/index.html'), 'index.html');
    await expect(it.page.locator('.excelike')).toHaveCount(5);
    await expect(it.page.locator('pre')).toHaveCount(5);
    await it.page.locator('#choose').click();
    await expect(it.page.locator('[data-dialog=columns]')).toBeVisible();
    expect(it.errors).toEqual([]);
  });

  test('Z09 配布物は、書いてある9ファイルだけ', () => {
    expect(readdirSync(at('dist')).sort()).toEqual(['browser.js', 'bundle.min.js', 'cjs', 'css', 'd.cts', 'd.ts', 'js', 'min.css', 'min.js'].map((end) => `excelike-table.${end}`).sort());
  });
});
