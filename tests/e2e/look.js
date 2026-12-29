// 画面を「測って」表示の崩れを見つける。ページの中で動く（外の変数を使わない）。
// look({ scope, font, lang, theme, state }) → [{ check, where, detail }]
export const look = ({ scope, font, lang, state, dark, col }) => {
  const out = [];
  const add = (check, where, detail = '') => {
    if (!out.some((o) => o.check === check && o.where === where)) out.push({ check, where, detail });
  };
  const root = document.querySelector(scope);
  if (!root) return [{ check: '出ない', where: scope, detail: '' }];
  const W = document.documentElement.clientWidth;
  const H = innerHeight;
  const name = (e) => {
    let p = e;
    while (p && !(typeof p.className === 'string' && p.className.trim())) p = p.parentElement;
    return p ? `.${p.className.trim().split(/\s+/)[0]}` : e.tagName;
  };
  const shown = (e) => {
    const c = getComputedStyle(e);
    return c.visibility !== 'hidden' && c.display !== 'none' && Number(c.opacity) > 0.05 && e.getClientRects().length > 0;
  };
  const inter = (a, b) => {
    const r = {
      left: Math.max(a.left, b.left),
      top: Math.max(a.top, b.top),
      right: Math.min(a.right, b.right),
      bottom: Math.min(a.bottom, b.bottom),
    };
    return r.right - r.left > 0 && r.bottom - r.top > 0 ? r : null;
  };
  const rgba = (s) => {
    const m = s.match(/[\d.]+/g).map(Number);
    return m.length < 4 ? [...m, 1] : m;
  };
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3]));
  const lum = (c) => {
    const [r, g, b] = c.map((v) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const backOf = (e) => {
    const st = [];
    for (let p = e; p; p = p.parentElement) {
      const c = rgba(getComputedStyle(p).backgroundColor);
      if (c[3] > 0) st.push(c);
      if (c[3] === 1) break;
    }
    let b = [255, 255, 255];
    for (const c of st.reverse()) b = over(c, b);
    return b;
  };
  // 1. 文字を全部ひろう
  const texts = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode;
    const s = n.textContent.trim();
    const e = n.parentElement;
    if (!s || !shown(e) || /^(SCRIPT|STYLE|OPTION)$/.test(e.tagName)) continue;
    const g = document.createRange();
    g.selectNodeContents(n);
    const full = g.getBoundingClientRect();
    if (full.width < 1) continue;
    let vis = { left: full.left, top: full.top, right: full.right, bottom: full.bottom };
    let cut = null;
    let scroll = false;
    for (let p = e; p && vis; p = p === root ? null : p.parentElement) {
      const c = getComputedStyle(p);
      if (c.position === 'fixed') break;
      if (c.overflowX === 'visible' && c.overflowY === 'visible') continue;
      const r = p.getBoundingClientRect();
      const s2 = /auto|scroll/.test(c.overflowX + c.overflowY);
      if (s2) scroll = true;
      else if ((full.right > r.right + 1.5 || full.left < r.left - 1.5) && !(c.textOverflow === 'ellipsis' && c.whiteSpace.includes('nowrap')))
        cut ??= `横${Math.round(Math.max(full.right - r.right, r.left - full.left))}px`;
      else if (full.bottom > r.bottom + 2.5 || full.top < r.top - 2.5)
        cut ??= `縦${Math.round(Math.max(full.bottom - r.bottom, r.top - full.top))}px`;
      vis = inter(vis, r);
    }
    if (cut && !scroll) add('文字が切れる', name(e), `「${s.slice(0, 14)}」${cut}`);
    if (vis) texts.push({ e, s, r: vis, full, scroll });
  }
  // 2. 自分の箱からはみ出す
  for (const t of texts) {
    const b = t.e.closest('button, th, td, .excelike-item, .excelike-page-size');
    if (!b || !root.contains(b)) continue;
    const r = b.getBoundingClientRect();
    const d = Math.max(t.r.right - r.right, r.left - t.r.left, t.r.bottom - r.bottom, r.top - t.r.top);
    if (d > 2) add('箱からはみ出す', `${name(t.e)}（${name(b)}の外）`, `「${t.s.slice(0, 14)}」${Math.round(d)}px`);
  }
  for (const h of root.querySelectorAll('thead th')) {
    const r = h.getBoundingClientRect();
    const t = h.querySelector('.excelike-title');
    const px = parseFloat(getComputedStyle(t).fontSize);
    const g = document.createRange();
    g.selectNodeContents(t);
    if (t.textContent.trim() && t.getBoundingClientRect().width < Math.min(g.getBoundingClientRect().width - 1, px * 1.9, r.width - 20))
      add('見出しの文字が出ない', '.excelike-title', `「${t.textContent}」残り幅${Math.round(t.getBoundingClientRect().width)}px`);
    for (const i of h.querySelectorAll('.excelike-filter, .excelike-sort')) {
      const q = i.getBoundingClientRect();
      const d = Math.max(q.right - r.right, r.left - q.left);
      if (d > 2) add('箱からはみ出す', `${name(i)}（見出しの外）`, `${Math.round(d)}px`);
    }
  }
  for (const e of root.querySelectorAll('button, input:not([type=checkbox], [type=range]), select, .excelike-item')) {
    if (!shown(e)) continue;
    const q = e.getBoundingClientRect();
    const need = parseFloat(getComputedStyle(e).fontSize) * 1.2;
    if (q.height < need) add('つぶれる', name(e), `高さ${Math.round(q.height)}px`);
  }
  if (scope !== '#table')
    for (const e of [root, ...root.querySelectorAll('*')])
      if (/auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1) add('横にはみ出す', name(e), `${e.scrollWidth - e.clientWidth}px`);
  // 3. 重なり（同じ見出し・同じ小窓・同じ帯の中）
  const icons = [...root.querySelectorAll('.excelike-filter, .excelike-sort')].filter(shown).map((e) => ({ e, s: '', r: e.getBoundingClientRect() }));
  const box = (e) => e.closest('th, td, .excelike-foot, .excelike-menu, .excelike-filter-popup, .excelike-dialog') || root;
  const items = [...texts, ...icons];
  const groups = new Map();
  for (const i of items) {
    const k = box(i.e);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(i);
  }
  for (const g of groups.values())
    for (let i = 0; i < g.length && g.length < 400; i++)
      for (let j = i + 1; j < g.length; j++) {
        const [a, b] = [g[i], g[j]];
        if (a.e.contains(b.e) || b.e.contains(a.e)) {
          if (a.e === b.e || !a.s || !b.s) continue;
        }
        const x = inter(a.r, b.r);
        if (x && x.right - x.left > 3 && x.bottom - x.top > 4)
          add(
            '重なる',
            [name(a.e), name(b.e)].sort().join('×'),
            `「${a.s.slice(0, 10)}」と「${b.s.slice(0, 10)}」${Math.round(x.right - x.left)}×${Math.round(x.bottom - x.top)}px`,
          );
      }
  // 4. 読めない色
  for (const t of texts) {
    if (t.e.closest(':disabled') || /^\p{Extended_Pictographic}/u.test(t.s)) continue;
    // 導入先の素のボタンはブラウザが描く。WebKit の答える背景色は、描いている色と違う（撮って確かめた）
    if (t.e.closest('td button:not([class])')) continue;
    const c = getComputedStyle(t.e);
    const b = backOf(t.e);
    const r = ratio(over(rgba(c.color), b), b);
    const px = parseFloat(c.fontSize);
    const need = px >= 24 || (px >= 18.66 && Number(c.fontWeight) >= 700) ? 3 : 4.5;
    if (r < need - 0.05) add(r < 2 ? '読めない色' : '色が薄い', name(t.e), `${r.toFixed(1)}:1「${t.s.slice(0, 10)}」`);
  }
  for (const e of root.querySelectorAll('.excelike-filter:not(.is-active) .excelike-icon')) {
    if (!shown(e.parentElement)) continue;
    const c = getComputedStyle(e);
    const col = e.classList.contains('up') ? c.borderBottomColor : e.classList.contains('down') ? c.borderTopColor : c.color;
    const b = backOf(e);
    const r = ratio(over(rgba(col), b), b);
    if (r < 2.95) add(r < 1.6 ? '見えない印' : '印が薄い', name(e), `${r.toFixed(1)}:1`);
  }
  for (const e of root.querySelectorAll('.excelike-filter.is-active .excelike-icon, .excelike-sort .excelike-icon')) {
    const c = getComputedStyle(e);
    const col = e.classList.contains('up') ? c.borderBottomColor : e.classList.contains('down') ? c.borderTopColor : c.color;
    const b = backOf(e);
    const r = ratio(over(rgba(col), b), b);
    if (r < 2.95) add(r < 1.6 ? '見えない印' : '印が薄い', `${name(e)}（効いている時）`, `${r.toFixed(1)}:1`);
  }
  // 5. 出たもの（小窓・⚙️・ダイアログ）が画面の中にあり、押せる
  if (scope !== '#table') {
    const r = (root.matches('.excelike-filter-popup') ? root : root.querySelector('.excelike-dialog-panel') || root).getBoundingClientRect();
    const d = { 左: -r.left, 右: r.right - W, 上: -r.top, 下: r.bottom - H };
    for (const [k, v] of Object.entries(d)) if (v > 1) add('画面の外に出る', `${state}の${k}`, `${Math.round(v)}px`);
    if (root.matches('.excelike-filter-popup') && W > 480 && col) {
      const h = document.querySelector(`#table .excelike-filter[data-column=${col}]`)?.closest('th')?.getBoundingClientRect();
      const f = document.querySelector('#table .excelike-scroll').getBoundingClientRect();
      if (h && h.right - f.left > 20 && f.right - h.left > 20 && h.right > 20 && h.left < W - 20 && f.top < H) {
        const dy = Math.max(r.top - h.bottom, h.top - r.bottom);
        const dx = Math.max(r.left - h.right, h.left - r.right);
        if (dy > 60 || dx > 60) add('見出しから離れる', '小窓', `縦${Math.round(dy)}px・横${Math.round(dx)}px`);
        if (-dy > 20 && -dx > 20) add('見出しを隠す', '小窓', `${Math.round(-dy)}px`);
      }
    }
    if (dark !== undefined) {
      const p = root.querySelector('.excelike-filter-popup, .excelike-dialog-panel') || root;
      const l = lum(backOf(p));
      if (Math.abs(l - dark) > 0.5) add('テーマが届かない', state, '表は暗いのに白いまま');
    }
  }
  for (const e of root.querySelectorAll('button, input, select, .excelike-sort, .excelike-item')) {
    if (!shown(e) || e.disabled) continue;
    const r = e.getBoundingClientRect();
    let v = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    let sc = false;
    for (let p = e.parentElement; p && v; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (c.overflowX !== 'visible' || c.overflowY !== 'visible') {
        v = inter(v, p.getBoundingClientRect());
        if (/auto|scroll/.test(c.overflowX + c.overflowY)) sc = true;
      }
      if (c.position === 'fixed') break;
    }
    if (!v) {
      if (!sc) add('隠れて押せない', name(e));
      continue;
    }
    v = inter(v, { left: 0, top: 0, right: W, bottom: H });
    if (!v) {
      if (scope !== '#table' && !sc) add('画面の外で押せない', name(e));
      continue;
    }
    if (v.right - v.left < 3 || v.bottom - v.top < 3) continue;
    const h = document.elementFromPoint((v.left + v.right) / 2, (v.top + v.bottom) / 2);
    if (h && !e.contains(h) && !h.contains(e) && !e.closest('label')?.contains(h) && root.contains(e)) {
      if (/送る/.test(state) && h.closest('.is-pinned, thead')) continue;
      add('ほかの物が上にある', `${name(e)}←${name(h)}`);
    }
  }
  // 6. 見出しと中身の列
  const ths = [...root.querySelectorAll('thead th')];
  const tds = [...(root.querySelector('tbody tr')?.children ?? [])];
  ths.forEach((h, i) => {
    if (!tds[i]) return;
    const [a, b] = [h.getBoundingClientRect(), tds[i].getBoundingClientRect()];
    if (Math.abs(a.left - b.left) > 1.5 || Math.abs(a.width - b.width) > 1.5)
      add(
        '見出しと中身がずれる',
        h.classList.contains('is-pinned') ? '固定した列' : '列',
        `${Math.round(a.left - b.left)}px・幅の差${Math.round(a.width - b.width)}px`,
      );
  });
  // 7. 固定した列・見出し
  const wrap = root.querySelector('.excelike-scroll');
  if (wrap) {
    const wr = wrap.getBoundingClientRect();
    const pins = ths.filter(
      (h, i) => h.classList.contains('is-pinned') && getComputedStyle(h).getPropertyValue(`--_start-${i}`).trim() !== 'auto',
    );
    let x = 0;
    pins.forEach((h, i) => {
      const l = h.getBoundingClientRect().left - wr.left;
      if (wrap.scrollLeft > 0 && Math.abs(l - x) > 3.5) add('固定した列の位置', `${pins.length}列固定`, `${i + 1}列目が${Math.round(l - x)}px ずれ`);
      x += h.getBoundingClientRect().width;
    });
    if (pins.length && ths.length > pins.length && x > wr.width * 0.85)
      add('固定で画面が埋まる', '固定した列', `表示${Math.round(wr.width)}px に固定${Math.round(x)}px`);
    for (const c of root.querySelectorAll('.is-pinned'))
      if (rgba(getComputedStyle(c).backgroundColor)[3] < 1 && wrap.scrollLeft > 0) add('固定した列が透ける', c.tagName);
    if (state === '縦に送る' && ths[0] && wrap.scrollTop > 0) {
      const d = ths[0].getBoundingClientRect().top - wr.top;
      if (Math.abs(d) > 3) add('見出しが残らない', '見出し', `${Math.round(d)}px`);
    }
    if (state === 'ふだん') {
      if (document.documentElement.scrollWidth > W + 1) add('ページが横に動く', 'ページ全体', `${document.documentElement.scrollWidth - W}px`);
      if (
        !root.querySelector('tbody tr') &&
        !/\S/.test(root.querySelector('tbody')?.innerText || '') &&
        !/データがありません|No data/.test(root.innerText)
      )
        add('0件の知らせがない', '表');
      if (
        ths.length &&
        root.querySelector('tbody tr') &&
        // 見出しと1行（背の高い行は、文字2行ぶんまで）が、送らなくても見える
        wr.height < root.querySelector('thead').offsetHeight + Math.min(root.querySelector('tbody tr').offsetHeight, parseFloat(getComputedStyle(root).fontSize) * 3 + 4) - 2
      )
        add('表がつぶれる', '表', `高さ${Math.round(wr.height)}px`);
    }
  }
  // 8. 文字の大きさの指定・言葉
  for (const t of texts) {
    const px = parseFloat(getComputedStyle(t.e).fontSize);
    if ((font >= 18 && px <= 14) || (font <= 10 && px >= 14)) add('文字の大きさが効かない', name(t.e), `指定${font}px・実際${px}px`);
  }
  for (const t of texts) {
    if (
      t.e.closest(
        'td, .excelike-title, .excelike-list, .excelike-column, .excelike-popup-title, .excelike-swatch, option, [data-action=language], [data-action=language] + .excelike-choices',
      )
    )
      continue;
    if (lang === 'ja' && /[A-Za-z]{3,}/.test(t.s.replace(/ExceLikeTable|LocalStorage|CSV|OK/g, '')))
      add('英語が残る', name(t.e), `「${t.s.slice(0, 24)}」`);
    if (lang === 'en' && /[ぁ-んァ-ヶ一-龥]/.test(t.s)) add('日本語が残る', name(t.e), `「${t.s.slice(0, 24)}」`);
  }
  return out;
};
