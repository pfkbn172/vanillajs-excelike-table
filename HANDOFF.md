# 開発の手引き

使い方は [README.ja.md](README.ja.md)、変更の経緯は [CHANGELOG.md](CHANGELOG.md) にあります。ここには、直す人が知っておくことだけを書きます。

## 作り

```
使う人の操作 ─→ ui/ ─→ table.js ─→ setState() ─→ 状態（初期値＋保存分＋変更分）
                  ↑                                      │
                  └──────── 描く ←── core/view.js ←──────┘
```

| 場所 | 役目 |
|---|---|
| `src/table.js` | 公開クラス。データと状態を持ち、部品をつなぐ。計算と描画はしない |
| `src/options.js` | 渡された指定を読み、初期値を埋め、動かないものを断る |
| `src/core/` | 計算だけ。画面（`document`）を知らないので、Node でそのまま検査できる |
| `src/ui/` | 描くだけ。渡された物を見せ、操作されたことを知らせる |
| `src/i18n.js` | 画面の言葉（英語・日本語） |
| `src/style.css` | 見た目。`--excelike-*` は導入先が変える所、`--_*` は内部 |
| `types/excelike-table.d.ts` | 型。`require()` 用はビルドで作る |

core の中の分担: `value`（値が何か）→ `column`（列）→ `filter`・`sort`・`rules`（計算）→ `view`（順につなぐ）。`state` は状態の検査、`memory` は何を覚えて何を戻すか、`storage` は保存先とのやりとり、`legacy` は 2.x の設定の引き継ぎ。

状態は3枚の重ね合わせ: **初期値**（指定から）→ **保存してあった分**（`memory.restore`。列が後から決まるたびに計算し直す）→ **この画面で変えた分**。保存するのは下の2枚だけ。

## 決まり

1. **状態を変える入り口は `#change()` だけ。** 公開の `setState()` は、それに書き間違いの知らせを足したもの。画面の操作も公開メソッドもここを通る。検査・保存・描き直し・`onChange` が1か所で済む。
2. **判断は1か所。** 「空白か」「数か」「日付か」は `core/value.js` と `core/date.js` だけで決める。ほかで書き直さない。
3. **データを HTML の文字にしない。** 要素は `ui/dom.js` の `h()` で作る。`innerHTML` は `ui/cell.js` の3か所（`render`・`renderCellHTML`・その文字を読む所）だけ。
4. **読み込んだだけで `window` や `document` に触らない。** Node で import できなくなる。
5. **導入先の関数は `guard()` で包む。** 例外が出ても表は止めず、1回だけ知らせる。
6. **クラスは `excelike-`、CSS 変数は `--excelike-`。** 表の外に効く指定を書かない。
   反対に、ページの CSS も表に届かせない。`style.css` は全体を `:is(.excelike, #excelike#excelike#excelike)` で包み（この id の要素は無い。強さを上げるためだけ）、部品はすべて `all: revert` から始める。新しい部品もこの中に書けば守られる。`host-css.spec.js` が、CSS の全項目を強い指定で書き換えても見た目が1つも変わらないことを確かめる。
7. **動きに迷ったら Excel と Google スプレッドシートに合わせる。** 独自の動きは使う人を混乱させる。
8. **計算の結果は `memo()` で覚える。** 引数が同じ物なら計算し直さない。配列やオブジェクトは書き換えず、新しく作る。

## 検査

```bash
npm run lint && npm run build && npm test
```

| 種類 | 見ること |
|---|---|
| `test:unit` | `src/core` の計算。網羅率 95% を下回ると失敗する |
| `test:node` | Node で import・require できるか |
| `test:types` | 型が説明書どおりに使えるか |
| `test:e2e` | 実際のブラウザで操作する。`dist/` を読むので、先にビルドする |

ブラウザの検査は `BROWSERS=chromium,firefox,webkit`、同時に動かす数は `WORKERS=2` で変えられます。

- `driver.js` … 部品の名前を知っているのはここだけ。名前を変えたらここを直す。
- `reliability.spec.js` … 保存が遅い・失敗する、データが後から来る、指・Shadow DOM・右から左・ほかの国の数字、指定の間違い。
- `look.js` … 画面を測って、切れ・重なり・つぶれ・はみ出し・読めない色を見つける。`display.spec.js` が14種類の設定を掛け合わせた272通りで使う。`ONLY=3,43` でその番号だけ、`SHOT=<フォルダ>` で撮影もする。
- `first-use.spec.js` … 初めて使う人がすぐ気づくこと。「要素や文字がある」ではなく「見える・つかめる・読める」を測る。画面の部品を足したら、文字の大きさ・配色・折り返し・スマホ・印刷・いろいろな置き場所で自分の目でも見てから、ここに足す。
- `host-css.spec.js` … 導入先のページの CSS が表に入り込まないか。計算後の値を全項目くらべる。文字の大きさは、WordPress のテーマと同じ強さの CSS の上で5段階とも確かめる。
- `documentation.spec.js` … 説明書のコードを実際に動かす。オプションやメソッドを足したら、README（日英）と型にも書かないと失敗する。

不具合を直す時は、先に「直す前は失敗する」検査を足します。

## 公開

1. `package.json` の version と `CHANGELOG.md` を直す
2. `npm pack --dry-run` で中身を見る（`dist` の9ファイルと文書だけ）
3. **先に GitHub へ push する。** npm の紹介ページは、README の画像を GitHub から読む（`docs/images/` が無いと割れる）
4. `npm publish`（検査が全部走ってから公開される）
5. タグ `vX.Y.Z` を push すると、GitHub の Release ができる
