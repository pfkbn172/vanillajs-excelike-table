// R で使う表を作る（設定の組み合わせ → 実際のページ）。
export const build = (o) => {
  const kinds = ['文字', '数', '日付', '金額', '状態'];
  const cols = Array.from({ length: o.列数 }, (_, i) => ({
    key: `c${i}`,
    title: ['品名', '数量', '更新日', '税込の合計金額（円）', '状態'][i % 5] + (i > 4 ? i : ''),
    kind: kinds[i % 5],
  }));
  const W = { 50: () => 50, 既定: () => undefined, 400: () => 400, 混在: (i) => [50, 260, 90, 120][i % 4] }[o.列幅];
  const P = o.固定 === '全部' ? 99 : o.固定;
  const T = {
    短い: (i) => `品${i}`,
    長い日本語: (i) => `大阪市中央区北浜にある倉庫の三階で保管している商品の名前その${i}`,
    区切りなしの長い英数: (i) => `SKU-${'ABCDEFGH01234567'.repeat(4)}-${i}`,
    空が多い: (i) => (i % 3 ? null : `品${i}`),
    部品と改行: (i) => `<b>品${i}</b><br><button type="button" style="font:inherit">詳細</button>`,
  }[o.中身];
  const blank = (i, v) => (o.中身 === '空が多い' && i % 2 ? null : v);
  const val = (k, i) =>
    ({
      文字: T(i),
      数: blank(i, (i * 37) % 101),
      日付: blank(i, `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`),
      金額: blank(i, i * 123456.5),
      状態: ['済', '未着手', '相手の返事を待っている'][i % 3],
    })[k];
  return {
    tableId: 'r',
    persistSettings: false,
    locale: o.言語,
    bordered: o.枠線,
    pagination: o.ページ送り === 'なし' ? false : { pageSize: 10, showSizeChanger: o.ページ送り === 'あり' },
    columns: cols.map((c, i) => ({
      key: c.key,
      title: c.title,
      width: W(i),
      pinned: i < P,
      ...(o.中身 === '部品と改行' && c.kind === '文字' ? { render: (v) => v } : {}),
    })),
    data: Array.from({ length: o.行数 }, (_, i) => Object.fromEntries(cols.map((c) => [c.key, val(c.kind, i)]))),
  };
};
const BOX = { ページ: '', 高さ300の箱: 'height:300px', 幅320の箱: 'width:320px;max-width:100%' };
export async function prepare(page, o) {
  await page.evaluate(
    async ([src, o]) => {
      const s = JSON.parse(o);
      window.t = new window.ExceLikeTable('#table', (0, eval)(`(${src})`)(s));
      await new Promise((r) => setTimeout(r, 30));
      window.t.setFontSize(s.文字);
      window.t.setCellPadding(s.余白);
      window.t.applyTheme(s.テーマ);
      if (s.書式) window.t.setRules([{ column: 'c1', operator: 'greater', value: '50', format: { backgroundColor: '#ffe0e0' }, applyTo: 'row' }]);
      await new Promise((r) => setTimeout(r, 60));
    },
    [build.toString(), JSON.stringify(o)],
  );
}
export const bodyOf = (o) =>
  `<div style="${BOX[o.置き場所]}"><div id="table" style="${o.置き場所 === '高さ300の箱' ? 'height:300px' : ''}"></div></div>`;
