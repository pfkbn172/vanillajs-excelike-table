/** Everything the package exports. Importing it does nothing on its own, so it is safe on a server. */
import { MIN_WIDTH } from './core/column.js';
import { MAX_RULES, OPERATORS } from './core/rules.js';
import { CELL_PADDINGS, FONT_SIZES, STATE_FIELDS, THEMES } from './core/state.js';
import { LOCALES, TEXTS } from './i18n.js';
import { MENU_ITEMS } from './options.js';
import { ColumnHelpers } from './helpers.js';
import { ExceLikeTable } from './table.js';

/** The values the options accept, for applications that build their own settings screen. */
const TABLE_CONFIG = Object.freeze({
  THEMES, FONT_SIZES, CELL_PADDINGS, MENU_ITEMS, STATE_FIELDS, OPERATORS, LOCALES: Object.keys(LOCALES), TEXTS, MIN_COLUMN_WIDTH: MIN_WIDTH, MAX_RULES,
});

export default ExceLikeTable;
export { ColumnHelpers, TABLE_CONFIG };
