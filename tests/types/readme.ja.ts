// README.ja.md の TypeScript の例（そのまま）と、列の例。説明書を直したら、ここも直す。
import ExceLikeTable, { type ExceLikeTableOptions } from 'vanillajs-excelike-table';

interface Person { id: number; name: string; age: number }

const options: ExceLikeTableOptions<Person> = {
  data: people,
  columns: ['name', { key: 'age', format: (age, person) => `${age}歳（${person.name}）` }],
};
new ExceLikeTable('#table', options);

import { ColumnHelpers } from 'vanillajs-excelike-table';

declare const people: Person[];
declare const data: Array<{ id: number; name: string; city: string; price: number; joined: string; state: string }>;
declare function edit(row: { id: number }): void;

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
