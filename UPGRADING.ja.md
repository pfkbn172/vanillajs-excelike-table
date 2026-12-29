# 2.x から 3 への更新

多くのアプリは、版を上げるだけで動きます。`new ExceLikeTable(置き場所, { data, columns, … })`、2.x の説明書にあるメソッド、`dist/` のファイル名、`import` と `require()` は同じです。使う人が 2.x で保存した設定は、最初の1回で読み込んで引き継ぎます。

[English](UPGRADING.md)

## 確かめること

**1. 表のクラス名を使っている CSS やテスト。** 導入先のページとぶつからないよう、すべて `excelike` で始まる名前になりました。ページの CSS も表には届かなくなりました。CSS 変数で変えるか、[CSS をカスケードレイヤーで読む](README.ja.md#見た目を合わせる)と、自分の指定が勝ちます。

| 2.x | 3 |
|---|---|
| `.table` | `.excelike-table` |
| `.table-container` | `.excelike-scroll` |
| `.header-title` | `.excelike-title` |
| `.sort-triangle`・`.sort-indicator` | `th[aria-sort="ascending"]`・`th[aria-sort="descending"]` |
| `.filter-btn` | `.excelike-filter`（絞り込み中は `.is-active`） |
| `.filter-dropdown` | `.excelike-filter-popup` |
| `.filter-btn-confirm`・`.filter-btn-cancel`・`.filter-btn-clear-column` | `[data-role="ok"]`・`[data-role="cancel"]`・`[data-role="clear"]` |
| `.table-menu-btn`・`.table-menu-item` | `.excelike-menu-btn`・`.excelike-item` |
| `.table-column-resizer`・`.resize-handle` | `.excelike-resize` |
| `.modal` | `.excelike-dialog` |
| `.action-btn`・`.status-badge` | `.excelike-actions button`・`.excelike-status` |
| `.pagination-controls`・`.page-size-select` | `.excelike-pages`・`.excelike-page-size` |
| `--theme-header-bg` などの `--theme-…` | `--excelike-header-bg` など（[一覧](README.ja.md#見た目を合わせる)） |

**2. 表の内部を直接使っているコード**（`table.state`・`table.options`・`table.render()`・`handleSort()` など）。外からは触れなくなりました。代わりのメソッドがあります。

| 2.x | 3 |
|---|---|
| `table.state.…` | `getState()`・`setState()` |
| `handleSort(列, 向き)` | `sort(列, 向き)` |
| `handleFilter(列, 値)` | `setFilters({ ...table.getFilters(), [列]: 値 })` |
| `handlePageChange(ページ)` | `setState({ page })` |
| `handleColumnToggle()`・`handleColumnPin()` | `setState({ hidden })`・`setState({ pinned })` |
| `updateColumnWidth(列, 幅)` | `setState({ widths: { [列]: 幅 } })` |
| `hasActiveFilter(列)` | `列 in table.getFilters()` |
| クリックを見張って変化に気づく | `onChange` |
| CSS でメニューを隠す | `menu: false` か、項目の一覧 |

**3. 動かない指定は `TypeError` になります。** 壊れた表を出す代わりに、どこが違うかを知らせます。置き場所が無い・同じ `key` の列が2つある・`columns` が配列でない・知らない配色、などです。

**4. `TABLE_CONFIG`** は、内部の定数ではなく、オプションに書ける値の一覧（`THEMES`・`FONT_SIZES`・`MENU_ITEMS` など）になりました。

**5. 自分で書いた `storageAdapter`。** `key` は `excelike-table:<tableId>` になりました。その名前に何も無い時だけ、2.x の `excelike_table_<tableId>` をもう一度聞きます。サーバーが失敗した時は `load` も失敗させ、`null` は「何も保存していない」時だけ返してください。

**6. `tableId` を書いていない表**は、ページごとに設定を覚えます。置き場所の id が同じでも、別のページとは共有しません。

`size: 'small' | 'middle' | 'large'` は今も動きます。新しい書き方は `cellPadding: 'narrow' | 'standard' | 'wide'` です。

## 使う人から見て変わること

- 列の幅を変えると、その列だけが変わります。前は、ほかの列も一緒に動いていました。
- 絞り込みは、どの列も値の一覧から始まり、上に「昇順・降順」があります（Excel と同じ）。OK を押すまで変わらず、外を押すと取り消しです。
- 数は右寄せになります。前のままにするには、列に `align: 'left'` を書きます。
- 数や日付の範囲で絞ると、空白の行は出ません。「空白の行も表示する」に印を付けると出ます。
- 絞り込みの一覧では、大文字と小文字だけの違い・見た目が同じ値は、1つにまとまります。
- `ColumnHelpers.actions()` の列は、CSV に出ません。
- 並べ替えや絞り込みのあとは、1ページ目のいちばん上から見えます。
- 変えたことはすぐ保存されます。「設定を保存」は無くなり、「LocalStorage を消去」は「表示を最初の状態に戻す」になりました。

## ブラウザ

Chrome・Edge 114、Firefox 125、Safari 17 以降です。それより古いブラウザが必要な時は 2.x をお使いください。
