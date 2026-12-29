# ExceLikeTable

Web アプリに組み込む、Excel のような表です。素の JavaScript で動きます。オブジェクトの配列を渡すだけで、並べ替え・絞り込み・列の幅と固定と表示・色付け・CSV 書き出しが使えます。操作は Excel や Google スプレッドシートと同じなので、使う人は迷いません。見るための表なので、セルをその場で書き換えることはできません。[行を押した時](#行を押した時)に、アプリの編集画面を開けます。

[![npm version](https://img.shields.io/npm/v/vanillajs-excelike-table.svg)](https://www.npmjs.com/package/vanillajs-excelike-table)
[![License: MIT](https://img.shields.io/npm/l/vanillajs-excelike-table.svg)](LICENSE)

[English](README.md) · [2.x からの更新](UPGRADING.ja.md) · [変更の履歴（英語）](CHANGELOG.md)

![絞り込みの小窓を開いた表](docs/images/table.ja.png)

- **1行で始められる。** 列・種類・絞り込みは、データから自動で決まります。
- **組み込むための作り。** メニュー、その中の1項目、並べ替え、絞り込み、ページ送り。アプリに要らないものは外せます。
- **ほかを壊さない。** 依存ライブラリなし・表の外に効くスタイルなし・外部への通信なし。厳しい CSP、フォームやダイアログの中、iframe、Shadow DOM でも動きます。
- **だれでも使える。** キーボード・読み上げ・指の操作に対応。日本語と英語つきで、ほかの言語も足せます。
- **小さくて速い。** JavaScript 28 KB・CSS 4 KB（gzip）。10万行の並べ替えが約0.1秒です。

## すぐに使う

### バンドラー（Vite・webpack など）を使う場合

```bash
npm install vanillajs-excelike-table
```

```html
<div id="table"></div>
```

```js
import ExceLikeTable from 'vanillajs-excelike-table';
import 'vanillajs-excelike-table/styles';

new ExceLikeTable('#table', {
  tableId: 'people',
  locale: 'ja',
  data: [
    { id: 1, 名前: '山田', 年齢: 28, 入社日: '2026-04-01' },
    { id: 2, 名前: '佐藤', 年齢: 32, 入社日: '2025-10-01' },
  ],
});
```

### ビルドなしで使う場合

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/vanillajs-excelike-table@3/dist/excelike-table.min.css">
<div id="table"></div>
<script src="https://cdn.jsdelivr.net/npm/vanillajs-excelike-table@3/dist/excelike-table.browser.js"></script>
<script>
  new ExceLikeTable('#table', {
    tableId: 'people',
    locale: 'ja',
    data: [
      { id: 1, 名前: '山田', 年齢: 28, 入社日: '2026-04-01' },
      { id: 2, 名前: '佐藤', 年齢: 32, 入社日: '2025-10-01' },
    ],
  });
</script>
```

`<link>` を書きたくない時は、スタイルも入った1ファイル `excelike-table.bundle.min.js` を使えます。

### React・Next.js などで使う場合

サーバー側で import しても問題ありません。表はブラウザ側で作り、`destroy()` で片付けます。

```jsx
'use client';
import { useEffect, useRef } from 'react';
import ExceLikeTable from 'vanillajs-excelike-table';
import 'vanillajs-excelike-table/styles';

export default function People({ rows }) {
  const container = useRef(null);
  const table = useRef(null);
  useEffect(() => {
    table.current = new ExceLikeTable(container.current, { tableId: 'people', locale: 'ja' });
    return () => table.current.destroy();
  }, []);
  useEffect(() => table.current.setData(rows), [rows]);
  return <div ref={container} />;
}
```

### TypeScript

型は同梱しています。行の型を書くと、列や関数にもその型が付きます。

```ts
import ExceLikeTable, { type ExceLikeTableOptions } from 'vanillajs-excelike-table';

interface Person { id: number; name: string; age: number }

const options: ExceLikeTableOptions<Person> = {
  data: people,
  columns: ['name', { key: 'age', format: (age, person) => `${age}歳（${person.name}）` }],
};
new ExceLikeTable('#table', options);
```

## 使わせる機能を選ぶ

最初は全部使えます。アプリに要らないものを外してください。

| したいこと | 指定 |
|---|---|
| 設定メニュー（⚙）を出さない | `menu: false` |
| メニューの項目を選ぶ（書いた順に並ぶ） | `menu: ['columns', 'csv']` |
| ただの表にする | `menu: false, sortable: false, filterable: false, resizable: false, pagination: false` |
| 1つの列だけ絞り込みを外す | `{ key: 'note', filterable: false }` |
| 使う人が外せない絞り込みをかける | `filters: { state: ['受付中'] }` と `{ key: 'state', filterable: false }` |
| 隠せない列にする | `{ key: 'name', hideable: false }` |
| 設定を覚えさせない | `persistSettings: false` |
| 列の幅だけ覚えさせる | `persistSettings: ['widths']` |

メニューの項目:

| 名前 | 画面の言葉 |
|---|---|
| `clearFilters` | すべての絞り込みを解除 |
| `columns` | 列の表示と固定 |
| `rules` | 条件付き書式 |
| `csv` | CSVで書き出す |
| `wrapText` | 長い文字を折り返す |
| `fontSize` | 文字の大きさ |
| `cellPadding` | 行の高さ |
| `theme` | 配色 |
| `language` | 言語 |
| `reset` | 表示を最初の状態に戻す |

メニューから外した機能もメソッドとして使えるので、アプリのボタンから呼べます。

```js
const table = new ExceLikeTable('#table', { data, menu: false });
exportButton.onclick = () => table.exportCSV({ filename: '社員.csv' });
columnsButton.onclick = () => table.showColumnSettings();
```

表の中で変えられない項目は保存もされません。「前の設定が残って戻せない」ということは起きません。

## 列

`columns` を省くと、データの項目ごとに列ができます。決めたい時は並べて書きます。文字だけなら `{ key }` の略です。

```js
import ExceLikeTable, { ColumnHelpers } from 'vanillajs-excelike-table';

new ExceLikeTable('#table', {
  data,
  columns: [
    { key: 'name', title: '名前', pinned: true, hideable: false },
    'city',
    { key: 'price', title: '価格', type: 'number', width: 120, format: (value) => (value === null ? '' : `${value}円`) },
    ColumnHelpers.date('joined', '入社日'),
    ColumnHelpers.status('state', '状態', { 在籍: '#237804', 休職: '#d48806' }),
    ColumnHelpers.actions('操作', [{ key: 'edit', label: '編集', onClick: (row) => edit(row) }]),
  ],
});
```

| 項目 | 省いた時 | |
|---|---|---|
| `key` | – | 列の名前（重ならないもの）。`dataIndex` があれば省ける |
| `dataIndex` | `key` | 値が入っている項目。オブジェクトの中の値を出す時は、`render` を使うか、先に行を作り直す |
| `title` | `key` | 見出しの文字 |
| `width` | 150 | 幅（px）。`120` か `'120px'` |
| `grow` | `width` が無ければ `true` | 空いた幅を分け合う |
| `type` | 値から決まる | `'text'`・`'number'`・`'date'`・`'boolean'`。並べ替え・絞り込み・寄せ方が決まる |
| `filterType` | `type` から | `'text'` は値の一覧だけ、`'range'` は範囲の画面から始まる。`'number'`・`'date-hierarchy'`（2.x の書き方）は `type` を決める |
| `align` | `type` から | `'left'`・`'center'`・`'right'` |
| `sortable` `filterable` `resizable` | `true` | 表全体の指定より優先 |
| `hideable` | `true` | `false` なら、使う人が隠せない |
| `pinned` `hidden` | `false` | 最初の状態 |
| `format` | – | `(値, 行, 言語) => 文字`。どんなデータでも安全 |
| `render` | – | `(値, 行) => 要素か HTML の文字`。**HTML はそのまま入る**（[安全性](#安全性)）。`format` も書くと、絞り込みの一覧と CSV には `format` の文字を使う |
| `csvValue` | – | `(値, 行) => CSV に書く値`。`false` なら、その列は CSV に出さない |
| `sorter` | – | `(行A, 行B, 向き) => 数`。昇順として書く。降順では行Aと行Bが入れ替わって呼ばれるので、いつも先頭や最後に置きたい行がある時は`向き`（`'asc'`・`'desc'`）を見る |
| `onFilter` | – | `(値, 行) => 真偽`。絞り込みで選んだ値に、その行が当てはまるか |

**ヘルパー**は普通の列の定義を返します。最後の引数で同じ項目を足せます: `text(key, title)`・`number(key, title, { currency })`・`date(key, title)`・`status(key, title, { 値: 色 })`・`actions(title, [{ key, label, onClick }])`。`actions` の列は名前が `actions` で、CSV には出ません。2つ置く時は、2つ目に名前を付けます: `actions(title, ボタン, { key: 'actions2' })`。

**種類**は、空白を除いた値から決まります。`'12'` は数、`'007'` は番号（文字）のまま、`2026-01-05`・`2026/1/5`・`2026年1月5日` は日付です。はっきり決めたい時は `type` を書いてください。

### 行を押した時

各行には `rowKey` の値が `data-row-key` として付いています。聞く場所は1つで足ります。

```js
document.querySelector('#table').addEventListener('click', (event) => {
  const row = event.target.closest('tr[data-row-key]');
  if (row && !event.target.closest('button, a')) openForm(row.dataset.rowKey);
});
```

保存が終わったら、新しい行を `setData()` に渡します。並べ替え・絞り込み・幅・ページはそのままです。

## オプション

| 名前 | 省いた時 | |
|---|---|---|
| `data` | `[]` | 行のオブジェクトの配列 |
| `columns` | データから | 上のとおり |
| `rowKey` | `'id'` | 項目の名前か `(行) => id`。各行の `data-row-key` に入る |
| `pagination` | `{ pageSize: 10 }` | `{ pageSize, showSizeChanger, pageSizes, current, showTotal }`。`false` で全部を1ページに。`pageSizes` は `[10, 20, 50, 100]`、`showTotal` は `(件数, [何件目から, 何件目まで]) => 文字` |
| `sortable` `filterable` `resizable` | `true` | 全部の列への指定 |
| `menu` | `true` | `false` か、項目の一覧 |
| `sort` | `null` | 最初の並び `{ column, direction }` |
| `filters` | `{}` | 最初の絞り込み（[書き方](#絞り込み)） |
| `rules` | `[]` | 最初の条件付き書式（[書き方](#条件付き書式)） |
| `theme` | `'classic'` | `classic` `modern` `professional` `ocean` `dark` `subtle` `vibrant` `nature` |
| `fontSize` | `'medium'` | `smallest` `small` `medium` `large` `largest` |
| `cellPadding` | `'standard'` | `narrow` `standard` `wide` |
| `wrapText` | `false` | 長い文字を切らずに折り返す |
| `locale` | `'en'` | `'ja'`・`'en'`・自分で足した言語 |
| `i18nMessages` | – | 画面の言葉の差し替え。`{ 'filter.ok': '絞り込む' }` か、言語ごとに `{ ja: { 'filter.ok': '絞り込む' } }`。名前の一覧は `TABLE_CONFIG.TEXTS` |
| `bordered` | `true` | 列の間の線 |
| `fillWidth` | `true` | 使う人が幅を変えるまで、置き場所いっぱいに広げる |
| `maxHeight` | – | この高さを超えたら、見出しを残して中だけ送る。`400` や `'60vh'` |
| `loading` | `false` | 読み込み中と示す |
| `tableId` | ページと置き場所の id | 設定を保存する名前。表ごとに違う名前を書いておくと、ページの住所が変わっても設定が残る |
| `persistSettings` | `true` | `false` か、覚える項目の一覧 |
| `storageAdapter` | `localStorage` | 設定の保存先（[書き方](#設定の保存)） |
| `renderCellHTML` | `false` | 値を HTML として表示。信用できるデータだけに |
| `onChange` | – | `(状態, 変わった項目) => {}`。変わるたびに呼ばれる。例: `['sort']` |

動かない指定をすると、どこが違うかを書いた `TypeError` が出ます。無い名前（`pagesize` のような書き間違い・データに無い列）は、コンソールで知らせます。

`TABLE_CONFIG` には、オプションに書ける値の一覧（`THEMES`・`FONT_SIZES`・`CELL_PADDINGS`・`MENU_ITEMS`・`STATE_FIELDS`・`OPERATORS`・`LOCALES`・`TEXTS`）が入っています。設定の画面を自分で作る時に使えます。

## メソッド

```js
const table = new ExceLikeTable('#table', { data });
```

| 名前 | |
|---|---|
| `setData(行)` `updateData(行)` | 行を入れ替える。並べ替え・絞り込み・幅は残る |
| `getData()` | 全部の行の写し |
| `getFilteredData()` | 絞り込みを通った行の写し（画面の順・全ページ） |
| `setColumns(列)` | 列を入れ替える |
| `sort(列, 'asc' \| 'desc')` `sort(null)` | 並べ替える・元の順に戻す |
| `setFilters(絞り込み)` `getFilters()` `clearFilters()` `clearAllFilters()` | |
| `setRules(規則)` `getRules()` | |
| `getState()` `setState(変更)` | 使う人が変えられる全部: `sort` `filters` `widths` `pinned` `hidden` `pageSize` `page` `fontSize` `cellPadding` `wrapText` `locale` `theme` `rules` |
| `applyTheme(名前)` `setLanguage(言語)` `setFontSize(大きさ)` `setCellPadding(大きさ)` | |
| `setLoading(true)` | 読み込み中の覆いを出す |
| `exportCSV({ filename, download, bom })` | 絞り込み・並べ替え後の全ページを `<tableId>.csv` として保存する。返り値は CSV の文字。`download: false` なら文字だけ |
| `showColumnSettings()` `showConditionalFormatting()` | 設定の画面を、アプリのボタンから開く |
| `clearSettings()` | 保存した設定を消して、最初の状態に戻す |
| `saveSettings()` `loadSettings()` | `persistSettings: false` の時だけ使う。できなかった時は `false` で解決する |
| `ready` | 保存した設定が入ったら解決する Promise。待つのは非同期の `storageAdapter` の時だけ |
| `destroy()` | 表を片付ける |

### 絞り込み

```js
table.setFilters({
  city: ['東京', '大阪', null],                 // この値だけ。null は空白のセル
  state: { exclude: ['終了'] },                 // これ以外
  price: { min: 100, max: 500, blanks: true },  // 範囲と、空白のセル
  joined: { from: '2026-04-01' },               // 日付
});
```

複数の列は「かつ」でつながります。大文字と小文字は区別しません（Excel と同じ）。`getFilters()` も同じ形で返します。

### 条件付き書式

```js
table.setRules([
  { column: 'stock', operator: 'less', value: 10, format: { backgroundColor: '#ffd6d6', bold: true } },
  { column: 'state', operator: 'equals', value: '終了', applyTo: 'row', format: { textColor: '#8c8c8c' } },
]);
```

条件: `equals`（等しい）`not-equals`（等しくない）`greater`（より大きい）`greater-equal`（以上）`less`（より小さい）`less-equal`（以下）`contains`（含む）`not-contains`（含まない）。`contains` は、画面の文字とデータの両方を見ます。`dataType` に `'text'`・`'number'`・`'date'` を書くと、列の種類とは別の比べ方になります。いくつも当てはまる時は、上にある規則が優先です。色は `#rrggbb` で書きます。文字の色を省くと、背景の上で読める色になります。背景を省いて文字の色だけにすると、`dark` の配色では明るめに変わります。

### CSV

見えている列を画面の順で、全ページ分書き出します。数と日付はデータのまま（`¥1,234` ではなく `1234`）、ほかは画面のとおりです。Excel で開いて文字化けせず、数式として動いてしまう文字は無害にします。

### 設定の保存

変えたらすぐ、`tableId` の名前で保存されます。保存するのは使う人が変えた項目だけなので、あとからアプリ側の初期値を変えても、触っていない人には新しい初期値が届きます。保存できない環境（プライベートモードなど）でも、表はそのまま使えます。`tableId` を書かない時、別のページの表とは（置き場所の id が同じでも）設定が混ざりません。

サーバーに保存する時は、次の形のオブジェクトを渡します。Promise を返しても構いません。`key` は `excelike-table:<tableId>` です。まだ何も保存されていない時は、2.x の名前（`excelike_table_<tableId>`）でも `load` を1度呼びます。

```js
async function request(key, method, settings) {
  const response = await fetch(`/settings/${encodeURIComponent(key)}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: settings && JSON.stringify(settings),
  });
  if (response.status === 404) return null;   // まだ何も保存していない
  if (!response.ok) throw new Error(`settings: ${response.status}`);
  return method === 'GET' ? response.json() : true;
}

new ExceLikeTable('#table', {
  tableId: 'people',
  storageAdapter: {
    load: (key) => request(key, 'GET'),
    save: (key, settings) => request(key, 'PUT', settings),
    remove: (key) => request(key, 'DELETE'),
  },
});
```

サーバーが失敗した時は、`load` も失敗させてください。`null` は「まだ何も保存していない」という意味です。読み込みに失敗すると、表は使えますが、読めなかった設定を上書きしないよう、自動では保存しません（`loadSettings()` で読み直せるか、リセットか保存をはっきり頼まれるまで）。保存は1つずつ順に送り、`load` は2秒まで待ちます。

## 見た目を合わせる

置き場所か、その親に CSS 変数を書きます。どの配色（`theme`）を選んでも、こちらが優先されます。地の色を決める時は、文字の色も組で決めてください。

```css
#table {
  --excelike-accent: #7a3cff;
  --excelike-header-bg: #f4f0ff;
  --excelike-header-text: #2b1a55;
  --excelike-radius: 0;
}
```

`--excelike-` のあとに: `font` `bg` `text` `muted` `line` `line-width` `hover` `header-bg` `header-text` `accent` `accent-text` `error` `radius` `shadow` `max-height` `color-scheme`（スクロールバーや入力欄の明暗。`light`・`dark`・`light dark`）。

クラスの名前はすべて `excelike` で始まり、表の外の見た目には影響しません。

反対に、ページ側の CSS も表の部品には届きません。`td { … }` をどれだけ強く書いても、文字の大きさ・線・ボタンは変わりません。ページから受け取るのは、書体と、表の上下にある行の文字の色だけです。セルの中に自分で描いたものには、ページの CSS がそのまま効きます（`!important` はいつも勝つので、`table`・`td`・`button` にそのまま付けるのは避けてください）。変数より細かく変えたい時は、CSS をカスケードレイヤーで読むと、レイヤーの外に書いた指定が勝ちます。

```css
@import url("excelike-table.css") layer(excelike);
.excelike-table td { vertical-align: top; }
```

## 動き

| | |
|---|---|
| 見出しを押す | 昇順 → 降順 → 元の順。空白はいつも最後 |
| 見出しの境目を動かす | その列だけ幅が変わる。ダブルクリックで中身に合わせる。Esc で取り消し |
| ろうとの印 | 並べ替え・検索・値を選ぶ・範囲。日付と数は、どの書き方でも見つかる（`1/5`・`2026年1月5日`・`1234`）。「現在の絞り込みに追加する」に印を付けると、見つけたものを足せる。OK を押すまで変わらない。Esc・キャンセル・外を押すと元のまま |
| キーボード | Tab で移動、Enter と Space で押す、矢印でメニューの移動と列の幅の変更 |
| 並べ替えや絞り込みのあと | 1ページ目のいちばん上から見える |
| 右から左に書くページ | `dir="rtl"` に従い、固定した列から順に右から並ぶ |
| 印刷 | いまのページの行を、ボタンなしで紙の幅に合わせて出す |

## うまく出ない時

| 見え方 | 理由 |
|---|---|
| 線が無い・印がとても大きい | CSS が無い。`vanillajs-excelike-table/styles` を import するか、`<link>` を足す |
| `the container must be an element…` | 置き場所の `<div>` より先にスクリプトが動いた |
| 空の列がある | どの行にも無い項目の名前が、コンソールに出る |
| コードの初期値を変えても効かない | 前に自分で変えた設定が残っている。メニューの「表示を最初の状態に戻す」か `clearSettings()` |
| 数や日付の列が、文字として並ぶ | 半分より多くの値が、数や日付として読めない。列に `type` を書く |

そのほかは [Issue](https://github.com/pfkbn172/vanillajs-excelike-table/issues) へどうぞ。

## 安全性

値・見出し・絞り込みの候補は、いつも文字として表示します。HTML として入るのは、自分で書いた `render` が返す文字と、`renderCellHTML` を有効にした時だけです。人が打ち込んだ文字が入るなら、`format` を使うか、要素を返してください。

```js
render: (value) => Object.assign(document.createElement('strong'), { textContent: value })
```

詳しくは [SECURITY.md](SECURITY.md)（英語）にあります。

## 動くブラウザ

Chrome・Edge 114 以降、Firefox 125 以降、Safari 17 以降。公開のたびに、Chromium・Firefox・WebKit で、PC・タブレット・スマートフォンの大きさを検査しています。

## 開発

```bash
npm install
npx playwright install   # 検査用のブラウザ（最初だけ）
npm run dev              # 見本 http://localhost:4317
npm run build            # dist/
npm test                 # 単体・Node・型・ブラウザの検査
```

`src/core` は計算だけ（画面を知らない）、`src/ui` は描くだけ、`src/table.js` がつなぎます。

## ライセンス

[MIT](LICENSE) © [株式会社kiseeeen](https://kiseeeen.co.jp/)
