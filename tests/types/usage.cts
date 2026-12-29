// CommonJS: require() returns the class itself, which also carries the named exports.
import ExceLikeTable = require('vanillajs-excelike-table');

const table = new ExceLikeTable('#a', { data: [{ id: 1 }] });
const column: ExceLikeTable.ExceLikeTableColumn = ExceLikeTable.ColumnHelpers.text('id', 'ID');
const same: typeof ExceLikeTable = ExceLikeTable.default;
console.log(table.getData(), column, same, ExceLikeTable.TABLE_CONFIG.THEMES);
