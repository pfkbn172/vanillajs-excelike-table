/**
 * Settings saved by version 2, read once so that people keep their view after an upgrade.
 * They are left in place: going back to version 2 still works. `reset` removes them.
 */
import { toDay } from './date.js';
import { isRecord } from './util.js';
import { isBlank } from './value.js';

/** Order matters: settings, state, theme, rules. */
export const version2Keys = (id) => [`excelike_table_${id}`, `excelike-table-${id}-state`, `excelike-table-theme-${id}`, `excelike_${id}_cf_rules`];

const entries = (value) => (isRecord(value) ? Object.entries(value) : []);
const DEFAULTS = { fontSize: 'medium', cellPadding: 'standard', pageSize: 10 };

function readFilters(saved, columns) {
  const blanks = (name, key) => saved[name]?.[key] !== false;
  const isUsable = (key, values) => {
    // Version 2 mixed "2026" and "2026-Jan" group names into the days of a date column.
    const isDate = columns.find((column) => column.key === key)?.type === 'date';
    return Array.isArray(values) && (!isDate || values.every((value) => isBlank(value) || toDay(value)));
  };
  return Object.fromEntries([
    ...entries(saved.filters).filter(([key, values]) => isUsable(key, values)),
    ...entries(saved.rangeFilters).map(([key, range]) => [key, { min: range?.min, max: range?.max, blanks: blanks('rangeIncludeBlanks', key) }]),
    ...entries(saved.dateRangeFilters).map(([key, range]) => [key, { from: range?.startDate, to: range?.endDate, blanks: blanks('dateRangeIncludeBlanks', key) }]),
  ]);
}

/** @returns {object} changes in the current form, still to be checked */
export function fromVersion2([settings, state, theme, rules], columns) {
  const { widths, pinned } = state?.columnState ?? {};
  const wide = [...entries(settings?.columnWidths), ...entries(widths)].filter(([key, width]) => !columns.some((column) => column.key === key && column.width === width));
  const changed = Object.entries(DEFAULTS).filter(([name, value]) => settings?.[name] && settings[name] !== value).map(([name]) => [name, settings[name]]);
  const visible = entries(settings?.visibleColumns);
  const pins = entries(settings?.pinnedColumns).filter(([, on]) => on).map(([key]) => key);
  const filters = { ...readFilters(settings ?? {}, columns), ...readFilters(state?.filterState ?? {}, columns) };
  return {
    ...Object.fromEntries(changed),
    ...(state?.sortState?.column && { sort: state.sortState }),
    ...(wide.length && { widths: Object.fromEntries(wide) }),
    ...(visible.some(([, on]) => on === false) && { hidden: visible.filter(([, on]) => on === false).map(([key]) => key) }),
    ...((pins.length || pinned?.length) && { pinned: pins.length ? pins : pinned }),
    ...(settings?.language && { locale: settings.language }),
    ...(theme?.preset && { theme: theme.preset }),
    ...(Array.isArray(rules?.rules) && rules.rules.length && { rules: [...rules.rules].filter((rule) => rule?.enabled !== false).sort((a, b) => a.priority - b.priority) }),
    ...(Object.keys(filters).length && { filters }),
  };
}
