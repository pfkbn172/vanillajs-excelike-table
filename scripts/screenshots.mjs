/** Take the pictures of the README again: npm run build && node scripts/screenshots.mjs */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const path = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const [css, js] = await Promise.all(['dist/excelike-table.css', 'dist/excelike-table.browser.js'].map((name) => readFile(path(name), 'utf8')));

const WORDS = {
  en: {
    file: 'table.png', keys: ['Product', 'Category', 'Price', 'Stock', 'Updated', 'State'], currency: '$',
    products: ['Oak desk', 'Desk lamp', 'Office chair', 'Bookshelf', 'Notebook A5', 'Fountain pen', 'Monitor arm', 'Whiteboard'],
    categories: ['Furniture', 'Lighting', 'Furniture', 'Furniture', 'Stationery', 'Stationery', 'Accessories', 'Accessories'], states: ['On sale', 'Paused'],
  },
  ja: {
    file: 'table.ja.png', keys: ['商品', '分類', '価格', '在庫', '更新日', '状態'], currency: '¥',
    products: ['オークの机', 'デスクライト', 'オフィスチェア', '本棚', 'ノート A5', '万年筆', 'モニターアーム', 'ホワイトボード'],
    categories: ['家具', '照明', '家具', '家具', '文房具', '文房具', '周辺機器', '周辺機器'], states: ['販売中', '停止中'],
  },
};
const PRICES = [420, 68, 310, 185, 6, 95, 120, 74];
const STOCK = [12, 45, 7, 23, 310, 4, 31, 9];

const browser = await chromium.launch();
for (const [locale, words] of Object.entries(WORDS)) {
  const page = await browser.newPage({ viewport: { width: 980, height: 560 }, deviceScaleFactor: 2, locale });
  await page.setContent(`<!doctype html><html lang="${locale}"><style>body{margin:24px;font:15px system-ui,"Noto Sans JP",sans-serif}${css}</style><div id="table"></div></html>`);
  await page.addScriptTag({ content: js });
  await page.evaluate(({ locale: language, words: w, prices, stock }) => {
    const { ExceLikeTable, ColumnHelpers } = window;
    const [product, category, price, amount, updated, state] = w.keys;
    const data = Array.from({ length: 48 }, (_, i) => {
      const n = i % 8;
      return { [product]: w.products[n], [category]: w.categories[n], [price]: prices[n] * (language === 'ja' ? 100 : 1), [amount]: stock[n] + (i > 7 ? i : 0), [updated]: `2026-${String(12 - (i % 9)).padStart(2, '0')}-${String(3 + n * 3).padStart(2, '0')}`, [state]: w.states[n === 3 ? 1 : 0] };
    });
    const colors = { [w.states[0]]: '#237804', [w.states[1]]: '#8c8c8c' };
    new ExceLikeTable('#table', {
      data, locale: language, tableId: 'picture', pagination: { pageSize: 8, pageSizes: [8, 20, 50] },
      columns: [product, category, ColumnHelpers.number(price, price, { currency: w.currency }), { key: amount }, ColumnHelpers.date(updated, updated), ColumnHelpers.status(state, state, colors)],
      rules: [{ column: amount, operator: 'less', value: 10, format: { backgroundColor: '#ffd6d6' } }],
      filters: { [category]: { exclude: [w.categories[1]] } },
    });
  }, { locale, words, prices: PRICES, stock: STOCK });
  await page.locator('.excelike-filter').nth(1).click();
  await page.screenshot({ path: path(`docs/images/${words.file}`) });
  await page.close();
}
await browser.close();
