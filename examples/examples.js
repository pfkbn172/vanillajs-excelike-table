/* global ExceLikeTable, ColumnHelpers */
const NAMES = ['山田 太郎', '佐藤 花子', '鈴木 一郎', '高橋 美咲', '田中 健', '伊藤 葵', '渡辺 翔', '中村 結衣'];
const CITIES = ['東京', '大阪', '名古屋', '福岡', '札幌'];
const STATES = ['在籍', '在籍', '在籍', '休職', '退職'];
const staff = Array.from({ length: 60 }, (_, i) => ({
  id: i + 1,
  名前: `${NAMES[i % NAMES.length]}`,
  勤務地: CITIES[(i * 7) % CITIES.length],
  年収: i % 11 === 5 ? null : 3_800_000 + ((i * 37) % 50) * 100_000,
  入社日: `${2012 + (i % 14)}-${String(((i * 5) % 12) + 1).padStart(2, '0')}-01`,
  状態: STATES[i % STATES.length],
}));

const columns = [
  { key: '名前', pinned: true, hideable: false },
  '勤務地',
  ColumnHelpers.number('年収', '年収', { currency: '¥' }),
  ColumnHelpers.date('入社日', '入社日'),
  ColumnHelpers.status('状態', '状態', { 在籍: '#237804', 休職: '#d48806', 退職: '#8c8c8c' }),
];

/** Each example: the code people see is the code that runs. */
const EXAMPLES = {
  simple: () => new ExceLikeTable('#simple', { data: staff, locale: 'ja' }),

  columns: () => new ExceLikeTable('#columns', {
    data: staff,
    locale: 'ja',
    columns: [...columns, ColumnHelpers.actions('操作', [{ key: 'edit', label: '編集', onClick: (row) => alert(`${row.名前} さんを編集`) }])],
    sort: { column: '年収', direction: 'desc' },
    rules: [{ column: '年収', operator: 'less', value: 5000000, format: { backgroundColor: '#fff1b8' } }],
  }),

  embedded() {
    const table = new ExceLikeTable('#embedded', { data: staff, columns, locale: 'ja', menu: false, pagination: { pageSize: 5, showSizeChanger: false } });
    document.querySelector('#export').onclick = () => table.exportCSV({ filename: '社員.csv' });
    document.querySelector('#choose').onclick = () => table.showColumnSettings();
  },

  'read-only': () => new ExceLikeTable('#read-only', {
    data: staff.slice(0, 5), columns, locale: 'ja', menu: false, sortable: false, filterable: false, resizable: false, pagination: false,
  }),

  'own-look': () => new ExceLikeTable('#own-look', { data: staff, columns, locale: 'ja', pagination: false, maxHeight: 320, menu: ['columns', 'csv'] }),
};

for (const [id, run] of Object.entries(EXAMPLES)) {
  run();
  const code = document.createElement('pre');
  code.textContent = String(run).replace(/^\(\) => |^\w+\(\) \{\n|\n {2}\}$/g, '').replace(/^ {2,4}/gm, (indent) => indent.slice(2));
  document.getElementById(id).after(code);
}
