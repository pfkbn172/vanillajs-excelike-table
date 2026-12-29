# ExceLikeTable

An Excel-like table for your web app, in plain JavaScript. Pass an array of objects and people can sort, filter, resize, pin and hide columns, highlight cells and export CSV — the way they already know from Excel and Google Sheets. It is for viewing: cells are not edited in place, but [a click on a row](#when-a-row-is-pressed) can open your own form.

[![npm version](https://img.shields.io/npm/v/vanillajs-excelike-table.svg)](https://www.npmjs.com/package/vanillajs-excelike-table)
[![License: MIT](https://img.shields.io/npm/l/vanillajs-excelike-table.svg)](LICENSE)

[日本語](README.ja.md) · [Upgrading from version 2](UPGRADING.md) · [Changelog](CHANGELOG.md)

![A table with a filter window open](docs/images/table.png)

- **One line to start.** Columns, types and filters are worked out from the data.
- **Made to be embedded.** Switch off anything your app does not need: the menu, single menu items, sorting, filters, pages.
- **Stays out of your way.** No dependencies, no global styles, no network requests. Works under a strict Content-Security-Policy, in forms, dialogs, iframes and Shadow DOM.
- **For everyone.** Keyboard, screen readers and touch. English and Japanese included, any other language can be added.
- **Small and fast.** 28 KB of JavaScript and 4 KB of CSS (gzip). Sorts 100,000 rows in about 0.1 s.

## Quick start

### With a bundler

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
  data: [
    { id: 1, name: 'Alice', age: 28, joined: '2026-04-01' },
    { id: 2, name: 'Bob', age: 32, joined: '2025-10-01' },
  ],
});
```

### Without a build step

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/vanillajs-excelike-table@3/dist/excelike-table.min.css">
<div id="table"></div>
<script src="https://cdn.jsdelivr.net/npm/vanillajs-excelike-table@3/dist/excelike-table.browser.js"></script>
<script>
  new ExceLikeTable('#table', {
    tableId: 'people',
    data: [
      { id: 1, name: 'Alice', age: 28, joined: '2026-04-01' },
      { id: 2, name: 'Bob', age: 32, joined: '2025-10-01' },
    ],
  });
</script>
```

`excelike-table.bundle.min.js` is one file with the styles inside, if you prefer not to have a `<link>`.

### React, Next.js and other frameworks

Importing on the server is safe. Create the table in the browser and remove it with `destroy()`:

```jsx
'use client';
import { useEffect, useRef } from 'react';
import ExceLikeTable from 'vanillajs-excelike-table';
import 'vanillajs-excelike-table/styles';

export default function People({ rows }) {
  const container = useRef(null);
  const table = useRef(null);
  useEffect(() => {
    table.current = new ExceLikeTable(container.current, { tableId: 'people' });
    return () => table.current.destroy();
  }, []);
  useEffect(() => table.current.setData(rows), [rows]);
  return <div ref={container} />;
}
```

### TypeScript

Types are included. Name the type of a row, and the columns and callbacks know it:

```ts
import ExceLikeTable, { type ExceLikeTableOptions } from 'vanillajs-excelike-table';

interface Person { id: number; name: string; age: number }

const options: ExceLikeTableOptions<Person> = {
  data: people,
  columns: ['name', { key: 'age', format: (age, person) => `${age} (${person.name})` }],
};
new ExceLikeTable('#table', options);
```

## Choose what people can do

Everything is on by default. Take away what your app does not need:

| You want | Options |
|---|---|
| No settings menu | `menu: false` |
| Only some menu items, in your order | `menu: ['columns', 'csv']` |
| A plain table | `menu: false, sortable: false, filterable: false, resizable: false, pagination: false` |
| No filter on one column | `{ key: 'note', filterable: false }` |
| A filter that people cannot remove | `filters: { state: ['Open'] }` with `{ key: 'state', filterable: false }` |
| A column that cannot be hidden | `{ key: 'name', hideable: false }` |
| Nothing remembered | `persistSettings: false` |
| Only column widths remembered | `persistSettings: ['widths']` |

Menu items: `clearFilters` `columns` `rules` `csv` `wrapText` `fontSize` `cellPadding` `theme` `language` `reset`.

A function you take out of the menu is still there as a method, so you can offer it from your own button:

```js
const table = new ExceLikeTable('#table', { data, menu: false });
exportButton.onclick = () => table.exportCSV({ filename: 'people.csv' });
columnsButton.onclick = () => table.showColumnSettings();
```

What people cannot change in the table is not remembered either, so nobody gets stuck with an old setting.

## Columns

Leave `columns` out to get one per key in the data. To take control, list them. A string is short for `{ key }`.

```js
import ExceLikeTable, { ColumnHelpers } from 'vanillajs-excelike-table';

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
```

| Property | Default | |
|---|---|---|
| `key` | – | Unique id. Required, unless `dataIndex` is given |
| `dataIndex` | `key` | Property of the row that holds the value. For a value inside another object, use `render` or prepare the rows |
| `title` | `key` | Text in the header |
| `width` | 150 | Width in px: `120` or `'120px'` |
| `grow` | `true` without `width` | Take a share of the free space |
| `type` | from the values | `'text'`, `'number'`, `'date'` or `'boolean'`. Decides how the column is sorted, filtered and aligned |
| `filterType` | from `type` | `'text'` offers only the list of values, `'range'` opens the range first. `'number'` and `'date-hierarchy'` (names from version 2) set the `type` |
| `align` | from `type` | `'left'`, `'center'` or `'right'` |
| `sortable` `filterable` `resizable` | `true` | Win over the options of the table |
| `hideable` | `true` | `false`: people cannot hide it |
| `pinned` `hidden` | `false` | How the column starts |
| `format` | – | `(value, row, locale) => text`. Safe for any data |
| `render` | – | `(value, row) => element or HTML string`. **HTML is inserted as it is**: see [Security](#security). With `format` too, the filter list and the CSV file use the text of `format` |
| `csvValue` | – | `(value, row) => value` for the CSV file, or `false` to leave the column out |
| `sorter` | – | `(rowA, rowB, direction) => number` for ascending order. Descending swaps the rows, so use `direction` for rows that must stay first or last |
| `onFilter` | – | `(value, row) => boolean`: does the row belong to a value chosen in the filter? |

**Helpers** return ordinary column definitions and accept the same properties as a last argument: `text(key, title)`, `number(key, title, { currency })`, `date(key, title)`, `status(key, title, { value: color })`, `actions(title, [{ key, label, onClick }])`. The column of `actions` has the key `actions` and is left out of the CSV file; give a second one its own key: `actions(title, buttons, { key: 'actions2' })`.

**Types** are decided from the values, ignoring blanks: `'12'` is a number, `'007'` stays a code, and `2026-01-05`, `2026/1/5` and `2026年1月5日` are dates. Give `type` when you know better.

### When a row is pressed

Each row carries its id (`rowKey`) as `data-row-key`, so one listener is enough:

```js
document.querySelector('#table').addEventListener('click', (event) => {
  const row = event.target.closest('tr[data-row-key]');
  if (row && !event.target.closest('button, a')) openForm(row.dataset.rowKey);
});
```

After saving, hand the new rows to `setData()`. Sorting, filters, widths and the page stay as they are.

## Options

| Option | Default | |
|---|---|---|
| `data` | `[]` | Array of row objects |
| `columns` | from the data | See above |
| `rowKey` | `'id'` | Property or `(row) => id`, written to `data-row-key` of each row |
| `pagination` | `{ pageSize: 10 }` | `{ pageSize, showSizeChanger, pageSizes, current, showTotal }`, or `false` for one long page. `pageSizes` is `[10, 20, 50, 100]`, `showTotal` is `(total, [from, to]) => text` |
| `sortable` `filterable` `resizable` | `true` | For all columns |
| `menu` | `true` | `false`, or a list of items |
| `sort` | `null` | `{ column, direction }` to start with |
| `filters` | `{}` | Filters to start with, see [below](#filters) |
| `rules` | `[]` | Conditional formatting to start with, see [below](#conditional-formatting) |
| `theme` | `'classic'` | `classic` `modern` `professional` `ocean` `dark` `subtle` `vibrant` `nature` |
| `fontSize` | `'medium'` | `smallest` `small` `medium` `large` `largest` |
| `cellPadding` | `'standard'` | `narrow` `standard` `wide` |
| `wrapText` | `false` | Wrap long text instead of cutting it off |
| `locale` | `'en'` | `'en'`, `'ja'`, or a language you add |
| `i18nMessages` | – | Your own words: `{ 'filter.ok': 'Apply' }`, or per language `{ fr: { 'filter.ok': 'Appliquer' } }`. `TABLE_CONFIG.TEXTS` has every key |
| `bordered` | `true` | Lines between columns |
| `fillWidth` | `true` | Fill the container until a person resizes a column |
| `maxHeight` | – | Height at which the rows scroll under the header: `400` or `'60vh'` |
| `loading` | `false` | Show that data is on its way |
| `tableId` | page and id of the container | Name under which settings are saved. Set it, a different one for each table: it keeps settings when the address of the page changes |
| `persistSettings` | `true` | `false`, or a list of the parts to remember |
| `storageAdapter` | `localStorage` | Your own place for settings, see [below](#saved-settings) |
| `renderCellHTML` | `false` | Show values as HTML. Only for data you trust |
| `onChange` | – | `(state, changed) => {}` after every change, for example `changed = ['sort']` |

An option that cannot work throws a `TypeError` that says what is wrong. A name that does not exist (`pagesize`, a column that is not there) is pointed out in the console.

`TABLE_CONFIG`, also exported, lists what the options accept (`THEMES`, `FONT_SIZES`, `CELL_PADDINGS`, `MENU_ITEMS`, `STATE_FIELDS`, `OPERATORS`, `LOCALES`, `TEXTS`) for applications that build their own settings screen.

## Methods

```js
const table = new ExceLikeTable('#table', { data });
```

| Method | |
|---|---|
| `setData(rows)` `updateData(rows)` | Replace the rows. Sorting, filters and widths stay |
| `getData()` | A copy of all rows |
| `getFilteredData()` | A copy of the rows that pass the filters, in the order shown, from all pages |
| `setColumns(columns)` | Other columns for the same table |
| `sort(column, 'asc' \| 'desc')` `sort(null)` | |
| `setFilters(filters)` `getFilters()` `clearFilters()` `clearAllFilters()` | |
| `setRules(rules)` `getRules()` | |
| `getState()` `setState(changes)` | Everything a person can change, as plain data: `sort` `filters` `widths` `pinned` `hidden` `pageSize` `page` `fontSize` `cellPadding` `wrapText` `locale` `theme` `rules` |
| `applyTheme(name)` `setLanguage(locale)` `setFontSize(size)` `setCellPadding(size)` | |
| `setLoading(true)` | Cover the table while data is loading |
| `exportCSV({ filename, download, bom })` | Download the filtered and sorted rows of all pages as `<tableId>.csv`. Returns the text; `download: false` returns it only |
| `showColumnSettings()` `showConditionalFormatting()` | Open the window from your own button |
| `clearSettings()` | Forget what was saved and return to the options |
| `saveSettings()` `loadSettings()` | Not needed unless `persistSettings` is `false`. They resolve to `false` when it did not work |
| `ready` | Promise that resolves when saved settings are applied. Only an asynchronous `storageAdapter` takes time |
| `destroy()` | Remove the table |

### Filters

```js
table.setFilters({
  city: ['Tokyo', 'Osaka', null],               // these values; null is a blank cell
  state: { exclude: ['Closed'] },               // everything but these
  price: { min: 100, max: 500, blanks: true },  // from … to …, and blank cells
  joined: { from: '2026-04-01' },               // days
});
```

Filters on several columns are combined with AND. Upper and lower case are the same, as in Excel. `getFilters()` returns the same forms.

### Conditional formatting

```js
table.setRules([
  { column: 'stock', operator: 'less', value: 10, format: { backgroundColor: '#ffd6d6', bold: true } },
  { column: 'state', operator: 'equals', value: 'Closed', applyTo: 'row', format: { textColor: '#8c8c8c' } },
]);
```

Operators: `equals` `not-equals` `greater` `greater-equal` `less` `less-equal` `contains` `not-contains`. `contains` looks at the text on the screen and at the data. `dataType: 'text'`, `'number'` or `'date'` compares in another way than the type of the column. When several rules match, the first in the list wins. Colours are written as `#rrggbb`. Without a text colour, one that is readable on the background is chosen; without a background, the `dark` theme lightens the text colour.

### CSV

Visible columns in the order shown, all pages. Numbers and dates are written as data (`1234`, not `$1,234`), everything else as shown. Excel shows the characters correctly. Text that a spreadsheet would run as a formula is made harmless.

### Saved settings

Changes are saved at once under `tableId`. Only what a person changed is saved, so a new default in your code still reaches everyone who never touched that setting. If saving is impossible (private mode, sandboxed iframe) the table simply works without it. Without a `tableId`, a table on another page has its own settings even if the container has the same id.

To keep settings on your server, pass an object with these methods. They may return promises. `key` is `excelike-table:<tableId>`; as long as nothing is saved under it, `load` is also asked once for the name version 2 used, `excelike_table_<tableId>`:

```js
async function request(key, method, settings) {
  const response = await fetch(`/settings/${encodeURIComponent(key)}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: settings && JSON.stringify(settings),
  });
  if (response.status === 404) return null;   // nothing saved yet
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

Let `load` fail when the server does: `null` means that nothing was saved. After a failure the table works, but does not save by itself until `loadSettings()` succeeds or somebody resets or saves, so that settings it could not read are never replaced. Changes are sent one after the other, and `load` has two seconds to answer.

## Your own look

Set CSS variables on the container or any parent. They win over the theme, whichever one is chosen: always set a background together with its text colour.

```css
#table {
  --excelike-accent: #7a3cff;
  --excelike-header-bg: #f4f0ff;
  --excelike-header-text: #2b1a55;
  --excelike-radius: 0;
}
```

`--excelike-` followed by: `font` `bg` `text` `muted` `line` `line-width` `hover` `header-bg` `header-text` `accent` `accent-text` `error` `radius` `shadow` `max-height` `color-scheme` (of scroll bars and native inputs: `light`, `dark` or `light dark`).

Every class starts with `excelike`, and nothing outside the table is styled.

The other way round, the style sheet of your page does not reach the parts of the table: no `td { … }`, however specific, changes its font size, borders or buttons. From the page the table takes only the font family and, for the line above and below it, the text colour. What you render into a cell is yours and keeps your styles. (`!important` always wins; avoid it on bare `table`, `td` or `button`.) To restyle a part beyond the variables, load the style sheet in a cascade layer; your own rules outside of it then win:

```css
@import url("excelike-table.css") layer(excelike);
.excelike-table td { vertical-align: top; }
```

## How it behaves

| | |
|---|---|
| Click a header | Ascending, descending, then the original order. Blanks are always last |
| Drag the edge of a header | Only that column changes. Double-click fits it to its content, Esc cancels |
| Funnel | Sort, search, pick values or a range. Search finds dates and numbers however they are written (`1/5`, `2026-01-05`, `1234`). Tick “Add to the current filter” to add what was found. Nothing changes until OK; Esc, Cancel or a click outside leaves everything as it was |
| Keyboard | Tab moves, Enter and Space press, arrow keys move in menus and resize a focused column edge |
| After sorting or filtering | The table shows the top of the first page |
| Right-to-left pages | Follows `dir="rtl"`: the columns, pinned ones first, run from the right |
| Printing | The rows of the current page, as wide as the sheet, without the buttons |

## If something looks wrong

| You see | Reason |
|---|---|
| No lines, large icons | The CSS is missing: import `vanillajs-excelike-table/styles` or add the `<link>` |
| `the container must be an element…` | The script ran before the `<div>` was on the page |
| A column is empty | The console says which key no row has |
| Default values in your code have no effect | You changed that setting before, and it is remembered: “Reset the view” in the menu, or `clearSettings()` |
| A column is sorted or aligned as text | More than half of its values are not numbers or dates. Give the column a `type` |

Anything else: [open an issue](https://github.com/pfkbn172/vanillajs-excelike-table/issues).

## Security

Values, titles and filter lists are always shown as text. Only two things are inserted as HTML: strings returned by your own `render`, and everything when `renderCellHTML` is on. If they can contain something people typed, use `format`, or return an element:

```js
render: (value) => Object.assign(document.createElement('strong'), { textContent: value })
```

See [SECURITY.md](SECURITY.md) for details and for reporting a problem.

## Browser support

Chrome and Edge 114+, Firefox 125+, Safari 17+. Every release is tested in Chromium, Firefox and WebKit, on desktop, tablet and phone sizes.

## Development

```bash
npm install
npx playwright install   # browsers for the tests, once
npm run dev              # examples at http://localhost:4317
npm run build            # dist/
npm test                 # unit, Node import, types and browser tests
```

`src/core` holds the logic and knows nothing about the page, `src/ui` draws, and `src/table.js` connects the two.

## License

[MIT](LICENSE) © [kiseeeen Inc.](https://kiseeeen.co.jp/)
