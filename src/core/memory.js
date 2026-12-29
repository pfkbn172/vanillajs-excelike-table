/**
 * What is remembered between visits. Only what people can change in this table is saved and brought
 * back, so nobody gets stuck with a setting that they cannot undo.
 */
import { matchLocale } from '../i18n.js';
import { fromVersion2 } from './legacy.js';
import { salvageState, STATE_FIELDS } from './state.js';
import { dict } from './util.js';

/** Parts of the state that are about columns, with the property that lets people change them. */
const SWITCH = { sort: 'sortable', filters: 'filterable', widths: 'resizable', hidden: 'hideable' };

/** Parts of the state whose menu item has another name. */
const MENU_ITEM_OF = { pinned: 'columns', hidden: 'columns', locale: 'language' };

/** The entries of one part whose column passes the test; undefined when a sort does not. */
function select(name, value, test) {
  if (name === 'sort') return value === null || test(value.column) ? value : undefined;
  if (Array.isArray(value)) return value.filter(test);
  return dict(Object.entries(value).filter(([key]) => test(key)));
}

/**
 * @param {object} features see readFeatures
 * @param {boolean|string[]} features.persist a list names exactly the parts to remember
 */
export function createMemory({ persist, menu, paging, defaults, messages }) {
  const isListed = Array.isArray(persist);

  /** May people change this part for this column? Columns that are not there yet follow the whole table. */
  const canChange = (name, columns) => (key) => {
    if (isListed) return true;
    const column = columns.find((other) => other.key === key);
    if (!column) return defaults[SWITCH[name]] !== false;
    // A column that filled the free space keeps the width it had when a person moved another one.
    return column[SWITCH[name]] || (name === 'widths' && column.grow);
  };

  const isRemembered = (name, columns) => {
    if (isListed) return persist.includes(name);
    if (name === 'pageSize') return Boolean(paging?.showSizeChanger);
    if (name in SWITCH && name !== 'hidden') return columns.length ? columns.some((column) => column[SWITCH[name]]) : defaults[SWITCH[name]] !== false;
    return menu.includes(MENU_ITEM_OF[name] ?? name);
  };

  /** The part of these changes that is remembered. */
  const keep = (changes, columns) => Object.fromEntries(
    STATE_FIELDS.filter((name) => changes[name] !== undefined && isRemembered(name, columns))
      .map((name) => [name, name in SWITCH ? select(name, changes[name], canChange(name, columns)) : changes[name]])
      .filter(([, value]) => value !== undefined),
  );

  /** What Storage found, as changes to the initial state. Columns that people cannot change stay as the application set them. */
  const restore = (saved, columns, initial) => {
    const changes = keep(salvageState(saved?.version2 ? fromVersion2(saved.version2, columns) : saved), columns);
    for (const name of ['filters', 'widths', 'hidden']) {
      if (!changes[name]) continue;
      const canPerson = canChange(name, columns);
      const fixed = select(name, initial[name], (key) => !canPerson(key));
      changes[name] = Array.isArray(fixed) ? [...fixed, ...changes[name]] : dict([...Object.entries(fixed), ...Object.entries(changes[name])]);
    }
    if (changes.locale) changes.locale = matchLocale(changes.locale, messages) ?? initial.locale;
    return changes;
  };

  return { keep, restore };
}
