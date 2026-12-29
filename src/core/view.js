/** From the data and the state to what is on screen. Each step is computed again only when its input changed. */
import { keysOf, normalizeDefinitions, resolveColumns, typesOf, visibleColumns } from './column.js';
import { filterRows } from './filter.js';
import { compileRules } from './rules.js';
import { createCollator, sortRows } from './sort.js';
import { clamp, memo } from './util.js';

/** @returns {(rows: object[], definitions: object[]|null, defaults: object) => object[]} the columns, see resolveColumns */
export function createColumns() {
  // Keys and types go through text, so that new data of the same shape keeps the same column objects.
  const keysText = memo((rows) => JSON.stringify(keysOf(rows)));
  const fromKeys = memo((keys) => normalizeDefinitions(JSON.parse(keys)));
  const typesText = memo((definitions, rows) => typesOf(definitions, rows).join());
  const resolve = memo((definitions, types, defaults) => resolveColumns(definitions, types.split(','), defaults));
  return (rows, definitions, defaults) => {
    const known = definitions ?? fromKeys(keysText(rows));
    return resolve(known, typesText(known, rows), defaults);
  };
}

/** @returns {(input: object) => object} */
export function createView() {
  const show = memo(visibleColumns);
  const collate = memo(createCollator);
  const filter = memo(filterRows);
  const sortBy = memo(sortRows);
  const compile = memo(compileRules);
  const slice = memo((rows, page, size) => rows.slice((page - 1) * size, page * size));

  /**
   * @param {object} input
   * @param {object[]} input.rows
   * @param {object[]} input.columns
   * @param {Map<string, {text: (row) => string}>} input.cells what each column shows, by key
   * @param {object} input.state
   * @param {number} input.page the page asked for; the result has the nearest one that exists
   * @param {boolean} input.paged
   */
  return ({ rows, columns, cells, state, page, paged }) => {
    const collator = collate(state.locale);
    const sorted = sortBy(filter(rows, columns, state.filters), columns, state.sort, collator);
    const pages = paged ? Math.max(1, Math.ceil(sorted.length / state.pageSize)) : 1;
    const current = clamp(page, 1, pages);
    return {
      collator,
      visible: show(columns, state.hidden, state.pinned),
      paint: compile(state.rules, columns, cells),
      sorted,
      pages,
      page: current,
      pageRows: paged ? slice(sorted, current, state.pageSize) : sorted,
    };
  };
}
