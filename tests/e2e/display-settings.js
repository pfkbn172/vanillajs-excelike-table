// 表示を変える設定の一覧と、「どの3つの組み合わせも必ず1回は出る」最小限の組み合わせ表を作る。
export const F = {
  テーマ: ['classic', 'modern', 'professional', 'ocean', 'dark', 'subtle', 'vibrant', 'nature'],
  文字: ['smallest', 'small', 'medium', 'large', 'largest'],
  余白: ['wide', 'standard', 'narrow'],
  言語: ['ja', 'en'],
  枠線: [true, false],
  ページ送り: ['あり', '件数の選択なし', 'なし'],
  固定: [0, 1, 2, '全部'],
  列数: [3, 8, 20],
  列幅: ['50', '既定', '400', '混在'],
  中身: ['短い', '長い日本語', '区切りなしの長い英数', '空が多い', '部品と改行'],
  行数: [0, 1, 10, 60],
  画面: ['PC', 'タブレット', 'スマホ縦', 'スマホ横'],
  置き場所: ['ページ', '高さ300の箱', '幅320の箱'],
  書式: [false, true],
};
export const VP = {
  PC: { width: 1280, height: 800 },
  タブレット: { width: 768, height: 1024 },
  スマホ縦: { width: 375, height: 667 },
  スマホ横: { width: 667, height: 375 },
};
const names = Object.keys(F);
const n = names.map((k) => F[k].length);
const rng = (s) => () => {
  s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
  return s / 2 ** 32;
};
/** 強さ3の被覆配列（貪欲法・種つき＝毎回同じ表）。 */
export function covering(seed = 7, tries = 30) {
  const r = rng(seed);
  const T = [];
  for (let a = 0; a < n.length; a++) for (let b = a + 1; b < n.length; b++) for (let c = b + 1; c < n.length; c++) T.push([a, b, c]);
  const left = T.map(([a, b, c]) => {
    const s = new Uint8Array(n[a] * n[b] * n[c]);
    s.left = s.length;
    return s;
  });
  const at = (i, v) => {
    const [a, b, c] = T[i];
    return (v[a] * n[b] + v[b]) * n[c] + v[c];
  };
  let total = left.reduce((s, x) => s + x.length, 0);
  const all = total;
  const rows = [];
  while (total > 0) {
    let best = null;
    let gain = -1;
    for (let k = 0; k < tries; k++) {
      const v = n.map((m) => Math.floor(r() * m));
      const open = left.flatMap((s, i) => (s.left ? [i] : []));
      const i = open[Math.floor(r() * open.length)];
      let p = Math.floor(r() * left[i].left);
      const q = left[i].findIndex((x) => !x && p-- === 0);
      const [a, b, c] = T[i];
      v[a] = Math.floor(q / (n[b] * n[c]));
      v[b] = Math.floor(q / n[c]) % n[b];
      v[c] = q % n[c];
      const order = names
        .map((_, j) => j)
        .filter((j) => ![a, b, c].includes(j))
        .sort(() => r() - 0.5);
      for (const j of order) {
        let top = -1;
        let pick = v[j];
        for (let x = 0; x < n[j]; x++) {
          v[j] = x;
          let g = 0;
          for (let t = 0; t < T.length; t++) if (T[t].includes(j) && !left[t][at(t, v)]) g++;
          if (g > top) {
            top = g;
            pick = x;
          }
        }
        v[j] = pick;
      }
      let g = 0;
      for (let t = 0; t < T.length; t++) if (!left[t][at(t, v)]) g++;
      if (g > gain) {
        gain = g;
        best = [...v];
      }
    }
    for (let t = 0; t < T.length; t++) {
      const q = at(t, best);
      if (!left[t][q]) {
        left[t][q] = 1;
        left[t].left--;
        total--;
      }
    }
    rows.push(best);
  }
  return { rows: rows.map((v) => Object.fromEntries(names.map((k, j) => [k, F[k][v[j]]]))), triples: all, product: n.reduce((a, b) => a * b, 1) };
}
