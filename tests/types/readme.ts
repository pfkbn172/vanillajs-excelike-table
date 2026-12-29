// README.md の TypeScript の例（そのまま）と、列の例。説明書を直したら、ここも直す。
import ExceLikeTable, { type ExceLikeTableOptions } from 'vanillajs-excelike-table';

interface Person { id: number; name: string; age: number }

const options: ExceLikeTableOptions<Person> = {
  data: people,
  columns: ['name', { key: 'age', format: (age, person) => `${age} (${person.name})` }],
};
new ExceLikeTable('#table', options);

import { ColumnHelpers } from 'vanillajs-excelike-table';

declare const people: Person[];
declare const data: Array<{ id: number; name: string; city: string; price: number; joined: string; state: string }>;
declare function edit(row: { id: number }): void;

new ExceLikeTable('#table', {
  data,
  columns: [
    { key: 'name', title: 'Name', pinned: true, hideable: false },
    'city',
    { key: 'price', title: 'Price', type: 'number', width: 120, format: (value) => (value === null ? '' : `$${value}`) },
    ColumnHelpers.date('joined', 'Joined'),
    ColumnHelpers.status('state', 'State', { Active: '#237804', Paused: '#d48806' }),
    ColumnHelpers.actions('Actions', [{ key: 'edit', label: 'Edit', onClick: (row) => edit(row) }]),
  ],
});
