// Compiled by `tsc` (npm run test:types) against the published types.
// Lines marked @ts-expect-error must stay errors: they guard against types becoming too loose.
import ExceLikeTable, { ColumnHelpers, TABLE_CONFIG, type ExceLikeTableColumn, type Rule, type TableState } from 'vanillajs-excelike-table';

interface Person {
  id: number;
  name: string;
  age: number;
}

const people: Person[] = [{ id: 1, name: 'Alice', age: 28 }];
const low: Rule = { column: 'age', operator: 'less', value: 20, format: { backgroundColor: '#ffd6d6' } };

new ExceLikeTable('#a', { data: people });
new ExceLikeTable(document.body, { data: people, columns: null, menu: false, pagination: false, persistSettings: ['widths'] });

const table = new ExceLikeTable<Person>('#b', {
  data: people,
  columns: ['name', { key: 'age', title: 'Age', align: 'right', format: (value, row, locale) => `${value} ${row.name} ${locale}` }, ColumnHelpers.number('age', 'Age', { currency: '¥' })],
  rowKey: (row) => row.id,
  locale: 'ja',
  menu: ['columns', 'csv'],
  pagination: { pageSize: 20, pageSizes: [20, 50] },
  sort: { column: 'age' },
  filters: { name: ['Alice'], age: { min: 20, blanks: true } },
  rules: [low],
  storageAdapter: { load: async () => null, save: async () => true, remove: async () => true },
  onChange(state, changed) { if (changed.includes('page')) console.log(state.page, state.sort?.direction); },
});

const csv: string = table.exportCSV({ download: false, bom: false });
const rows: Person[] = table.getFilteredData();
const state: TableState = table.getState();
const column: ExceLikeTableColumn<Person> = { dataIndex: 'name', render: () => document.createElement('b') };
table.setState(state);
table.setState({ sort: { column: 'age' }, page: 2 });
table.setFilters({ day: { from: new Date(), to: '2026-12-31' } });
table.sort('age', 'desc');
table.sort(null);
table.setRules(table.getRules());
table.setLanguage('fr');
table.ready.then((same) => same.getData());
ColumnHelpers.actions<Person>('', [{ key: 'edit', label: 'Edit', onClick: (row) => console.log(row.name) }]);
console.log(csv, rows, column, TABLE_CONFIG.THEMES);

// @ts-expect-error unknown column key for this row type
new ExceLikeTable<Person>('#c', { data: people, columns: ['salary'] });

// @ts-expect-error no such theme
table.applyTheme('pink');

// @ts-expect-error no such menu item
new ExceLikeTable('#c', { menu: ['print'] });

// @ts-expect-error no such part of the state
table.setState({ colour: 'red' });
