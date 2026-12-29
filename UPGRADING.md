# Upgrading from version 2 to 3

Most applications only change the version: `new ExceLikeTable(container, { data, columns, … })`, the methods in the README of version 2, the file names in `dist/` and `require()` / `import` stay the same. Settings that people saved with version 2 are read once and kept.

[日本語](UPGRADING.ja.md)

## Check these

**1. Your CSS and tests that use class names of the table.** Every class now starts with `excelike`, so that nothing collides with your page. The styles of the page no longer reach the table either: use the CSS variables, or [load the style sheet in a cascade layer](README.md#your-own-look) and your own rules win.

| Version 2 | Version 3 |
|---|---|
| `.table` | `.excelike-table` |
| `.table-container` | `.excelike-scroll` |
| `.header-title` | `.excelike-title` |
| `.sort-triangle`, `.sort-indicator` | `th[aria-sort="ascending"]`, `th[aria-sort="descending"]` |
| `.filter-btn` | `.excelike-filter` (`.is-active` while filtering) |
| `.filter-dropdown` | `.excelike-filter-popup` |
| `.filter-btn-confirm`, `.filter-btn-cancel`, `.filter-btn-clear-column` | `[data-role="ok"]`, `[data-role="cancel"]`, `[data-role="clear"]` |
| `.table-menu-btn`, `.table-menu-item` | `.excelike-menu-btn`, `.excelike-item` |
| `.table-column-resizer`, `.resize-handle` | `.excelike-resize` |
| `.modal` | `.excelike-dialog` |
| `.action-btn`, `.status-badge` | `.excelike-actions button`, `.excelike-status` |
| `.pagination-controls`, `.page-size-select` | `.excelike-pages`, `.excelike-page-size` |
| `--theme-header-bg` and other `--theme-…` | `--excelike-header-bg` and [others](README.md#your-own-look) |

**2. Code that uses the inside of the table** (`table.state`, `table.options`, `table.render()`, `handleSort()` …). It is private now. There is a method for each of these needs:

| Version 2 | Version 3 |
|---|---|
| `table.state.…` | `getState()`, `setState()` |
| `handleSort(key, direction)` | `sort(key, direction)` |
| `handleFilter(key, values)` | `setFilters({ ...table.getFilters(), [key]: values })` |
| `handlePageChange(page)` | `setState({ page })` |
| `handleColumnToggle()`, `handleColumnPin()` | `setState({ hidden })`, `setState({ pinned })` |
| `updateColumnWidth(key, width)` | `setState({ widths: { [key]: width } })` |
| `hasActiveFilter(key)` | `key in table.getFilters()` |
| Watching clicks to notice a change | `onChange` |
| Hiding the menu with CSS | `menu: false`, or a list of items |

**3. Options that cannot work now throw** a `TypeError` that says what is wrong, instead of showing a broken table: a container that does not exist, two columns with the same key, `columns` that is not an array, an unknown theme.

**4. `TABLE_CONFIG`** now lists the values the options accept (`THEMES`, `FONT_SIZES`, `MENU_ITEMS` …) instead of internal constants.

**5. Your own `storageAdapter`.** The key is `excelike-table:<tableId>` now. If nothing is saved under it, the table asks once more for `excelike_table_<tableId>`, the key of version 2. Let `load` fail when the server fails, and return `null` only when nothing was saved.

**6. Tables without a `tableId`** keep their settings per page: the same container id on two pages no longer shares them.

`size: 'small' | 'middle' | 'large'` still works; the new name is `cellPadding: 'narrow' | 'standard' | 'wide'`.

## What people will notice

- Changing the width of a column changes only that column. Before, the others moved with it.
- The filter window starts with the list of values for every column, and has "Sort ascending / descending" at the top, like Excel. Nothing changes until OK; a click outside cancels.
- Numbers are aligned to the right. Give `align: 'left'` to a column to keep it as it was.
- Blank cells do not match a number or date range unless "Also show blank rows" is ticked.
- “Tokyo” and “tokyo” are one choice in the filter list, and so are values that look the same.
- The CSV file has no column for `ColumnHelpers.actions()`.
- After sorting or filtering, the first page is shown from the top.
- Changes are saved at once, so there is no "Save settings" any more, and "Reset the view" takes the place of clearing LocalStorage.

## Browsers

Chrome and Edge 114, Firefox 125, Safari 17 or later. Stay on version 2 if you need older ones.
