/** Words on the screen. `{name}` is filled in. An application can override any of them with `i18nMessages`. */
import { dict, isRecord, own } from './core/util.js';

const en = {
  'table.label': 'Table',
  'table.empty': 'No data',
  'table.noMatch': 'No rows match the filters',
  'table.loading': 'Loading…',
  'value.blank': '(Blank)',

  'header.filter': 'Filter {column}',
  'header.filterActive': 'Filter {column} (active)',
  'header.resize': 'Width of {column}',
  'header.resizeHint': 'Drag to resize, double-click to fit the content',

  'filter.ascending': 'Sort ascending',
  'filter.descending': 'Sort descending',
  'filter.values': 'Values',
  'filter.range': 'Range',
  'filter.search': 'Search',
  'filter.selectAll': '(Select all)',
  'filter.selectAllResults': '(Select all results)',
  'filter.addResults': 'Add to the current filter',
  'filter.noResults': 'Nothing found',
  'filter.year': 'Year',
  'filter.month': 'Month',
  'filter.day': 'Day',
  'filter.expand': 'Show {value} in detail',
  'filter.min': 'From (at least)',
  'filter.max': 'To (at most)',
  'filter.from': 'Start date',
  'filter.to': 'End date',
  'filter.includeBlanks': 'Also show blank rows',
  'filter.dataRange': 'In the data: {min} – {max}',
  'filter.invalid': 'Please enter a valid value',
  'filter.reversed': 'The start is after the end',
  'filter.result': '{count} of {total} rows',
  'filter.clear': 'Clear filter',
  'filter.ok': 'OK',
  'filter.cancel': 'Cancel',

  'menu.label': 'Table settings',
  'menu.clearFilters': 'Clear all filters',
  'menu.columns': 'Show, hide and pin columns',
  'menu.rules': 'Conditional formatting',
  'menu.csv': 'Export as CSV',
  'menu.wrapText': 'Wrap long text',
  'menu.fontSize': 'Font size',
  'menu.cellPadding': 'Row height',
  'menu.language': 'Language',
  'menu.theme': 'Colours',
  'menu.reset': 'Reset the view',

  'fontSize.smallest': 'Smallest',
  'fontSize.small': 'Small',
  'fontSize.medium': 'Medium',
  'fontSize.large': 'Large',
  'fontSize.largest': 'Largest',
  'cellPadding.narrow': 'Low',
  'cellPadding.standard': 'Medium',
  'cellPadding.wide': 'High',
  'theme.classic': 'Classic',
  'theme.modern': 'Modern',
  'theme.professional': 'Professional',
  'theme.ocean': 'Ocean',
  'theme.dark': 'Dark',
  'theme.subtle': 'Subtle',
  'theme.vibrant': 'Vibrant',
  'theme.nature': 'Nature',

  'pagination.info': '{from}-{to} of {total}',
  'pagination.infoFiltered': '{from}-{to} of {total} (filtered from {all})',
  'pagination.filtered': '{total} (filtered from {all})',
  'pagination.page': 'Page {page} / {pages}',
  'pagination.pageSize': 'Rows per page',
  'pagination.perPage': '{size} / page',
  'pagination.first': 'First page',
  'pagination.previous': 'Previous page',
  'pagination.next': 'Next page',
  'pagination.last': 'Last page',

  'dialog.close': 'Close',
  'dialog.cancel': 'Cancel',
  'dialog.ok': 'OK',

  'columns.title': 'Show, hide and pin columns',
  'columns.pin': 'Pin left',
  'columns.showAll': 'Show all',

  'reset.title': 'Reset the view',
  'reset.message': 'Sorting, filters, column widths, conditional formatting and the other settings of this table go back to how they were at first. The data is not changed.',
  'reset.confirm': 'Reset',

  'rules.title': 'Conditional formatting',
  'rules.empty': 'No rules yet. A rule paints cells, for example when a number is below 10.',
  'rules.add': 'Add a rule',
  'rules.full': 'There can be up to {max} rules. Delete one to add another.',
  'rules.edit': 'Edit',
  'rules.delete': 'Delete',
  'rules.up': 'Move up (takes priority)',
  'rules.down': 'Move down',
  'rules.summary': '{column} {operator} {value}',
  'rules.newTitle': 'New rule',
  'rules.editTitle': 'Edit rule',
  'rules.column': 'Column',
  'rules.operator': 'Condition',
  'rules.value': 'Value',
  'rules.applyTo': 'Paint',
  'rules.background': 'Background',
  'rules.textColor': 'Text colour',
  'rules.bold': 'Bold',
  'rules.italic': 'Italic',
  'rules.underline': 'Underline',
  'rules.preview': 'Preview',
  'rules.sample': 'Sample 123',
  'rules.save': 'Save',
  'rules.valueMissing': 'Please enter a value.',
  'rules.valueInvalid': 'This column needs a number.',
  'rules.applyTo.cell': 'The cell only',
  'rules.applyTo.row': 'The whole row',
  'rules.is.equals': '=',
  'rules.is.not-equals': '≠',
  'rules.is.greater': '>',
  'rules.is.greater-equal': '≥',
  'rules.is.less': '<',
  'rules.is.less-equal': '≤',
  'rules.is.contains': 'contains',
  'rules.is.not-contains': 'does not contain',
  'rules.op.equals': 'is equal to',
  'rules.op.not-equals': 'is not equal to',
  'rules.op.greater': 'is greater than',
  'rules.op.greater-equal': 'is at least',
  'rules.op.less': 'is less than',
  'rules.op.less-equal': 'is at most',
  'rules.op.contains': 'contains',
  'rules.op.not-contains': 'does not contain',
};

const ja = {
  'table.label': '表',
  'table.empty': 'データがありません',
  'table.noMatch': '条件に合うデータがありません',
  'table.loading': '読み込み中…',
  'value.blank': '(空白)',

  'header.filter': '{column}で絞り込む',
  'header.filterActive': '{column}で絞り込み中',
  'header.resize': '{column}の幅',
  'header.resizeHint': 'ドラッグで幅を変える。ダブルクリックで中身に合わせる',

  'filter.ascending': '昇順',
  'filter.descending': '降順',
  'filter.values': '値で選ぶ',
  'filter.range': '範囲で絞る',
  'filter.search': '検索',
  'filter.selectAll': '(すべて選択)',
  'filter.selectAllResults': '(検索結果をすべて選択)',
  'filter.addResults': '現在の絞り込みに追加する',
  'filter.noResults': '見つかりません',
  'filter.year': '年',
  'filter.month': '月',
  'filter.day': '日',
  'filter.expand': '{value}の中を見る',
  'filter.min': '下限（以上）',
  'filter.max': '上限（以下）',
  'filter.from': '開始日',
  'filter.to': '終了日',
  'filter.includeBlanks': '空白の行も表示する',
  'filter.dataRange': 'データの範囲: {min} 〜 {max}',
  'filter.invalid': '正しい値を入れてください',
  'filter.reversed': '範囲の始めと終わりが逆になっています',
  'filter.result': '{total}件中{count}件',
  'filter.clear': '絞り込みを解除',
  'filter.ok': 'OK',
  'filter.cancel': 'キャンセル',

  'menu.label': '表の設定',
  'menu.clearFilters': 'すべての絞り込みを解除',
  'menu.columns': '列の表示と固定',
  'menu.rules': '条件付き書式',
  'menu.csv': 'CSVで書き出す',
  'menu.wrapText': '長い文字を折り返す',
  'menu.fontSize': '文字の大きさ',
  'menu.cellPadding': '行の高さ',
  'menu.language': '言語',
  'menu.theme': '配色',
  'menu.reset': '表示を最初の状態に戻す',

  'fontSize.smallest': '最小',
  'fontSize.small': '小',
  'fontSize.medium': '中',
  'fontSize.large': '大',
  'fontSize.largest': '最大',
  'cellPadding.narrow': '低い',
  'cellPadding.standard': '標準',
  'cellPadding.wide': '高い',
  'theme.classic': 'クラシック',
  'theme.modern': 'モダン',
  'theme.professional': 'プロフェッショナル',
  'theme.ocean': 'オーシャン',
  'theme.dark': 'ダーク',
  'theme.subtle': 'やわらか',
  'theme.vibrant': 'ビビッド',
  'theme.nature': 'ナチュラル',

  'pagination.info': '{total}件中{from}-{to}件',
  'pagination.infoFiltered': '{total}件中{from}-{to}件（全{all}件）',
  'pagination.filtered': '{total}件（全{all}件）',
  'pagination.page': 'ページ {page} / {pages}',
  'pagination.pageSize': '1ページの件数',
  'pagination.perPage': '{size}件ずつ',
  'pagination.first': '最初のページ',
  'pagination.previous': '前のページ',
  'pagination.next': '次のページ',
  'pagination.last': '最後のページ',

  'dialog.close': '閉じる',
  'dialog.cancel': 'キャンセル',
  'dialog.ok': 'OK',

  'columns.title': '列の表示と固定',
  'columns.pin': '左に固定',
  'columns.showAll': 'すべて表示',

  'reset.title': '表示を最初の状態に戻す',
  'reset.message': 'この表の並べ替え・絞り込み・列の幅・条件付き書式などの設定を、すべて最初の状態に戻します。データは変わりません。',
  'reset.confirm': '戻す',

  'rules.title': '条件付き書式',
  'rules.empty': 'まだルールがありません。「10より小さい数に色を付ける」のように、条件に合うセルを目立たせます。',
  'rules.add': 'ルールを追加',
  'rules.full': 'ルールは{max}件までです。追加するには、どれかを削除してください。',
  'rules.edit': '編集',
  'rules.delete': '削除',
  'rules.up': '上へ（優先する）',
  'rules.down': '下へ',
  'rules.summary': '{column} {operator} {value}',
  'rules.newTitle': 'ルールの追加',
  'rules.editTitle': 'ルールの編集',
  'rules.column': '列',
  'rules.operator': '条件',
  'rules.value': '値',
  'rules.applyTo': '色を付ける所',
  'rules.background': '背景の色',
  'rules.textColor': '文字の色',
  'rules.bold': '太字',
  'rules.italic': '斜体',
  'rules.underline': '下線',
  'rules.preview': '見本',
  'rules.sample': '見本 123',
  'rules.save': '保存',
  'rules.valueMissing': '値を入れてください。',
  'rules.valueInvalid': 'この列には、数を入れてください。',
  'rules.applyTo.cell': 'そのセルだけ',
  'rules.applyTo.row': '行の全体',
  'rules.is.equals': '＝',
  'rules.is.not-equals': '≠',
  'rules.is.greater': '＞',
  'rules.is.greater-equal': '≧',
  'rules.is.less': '＜',
  'rules.is.less-equal': '≦',
  'rules.is.contains': 'に含む:',
  'rules.is.not-contains': 'に含まない:',
  'rules.op.equals': '次の値に等しい',
  'rules.op.not-equals': '次の値に等しくない',
  'rules.op.greater': '次の値より大きい',
  'rules.op.greater-equal': '次の値以上',
  'rules.op.less': '次の値より小さい',
  'rules.op.less-equal': '次の値以下',
  'rules.op.contains': '次の文字を含む',
  'rules.op.not-contains': '次の文字を含まない',
};

const MESSAGES = { en, ja };
export const LOCALES = { en: 'English', ja: '日本語' };

/** `custom` is either { ja: { key: text } } per language, or { key: text } for every language. */
const isPerLanguage = (custom) => Object.values(custom).some(isRecord);

function overrides(locale, custom) {
  if (!isRecord(custom)) return {};
  return isPerLanguage(custom) ? custom[locale] ?? {} : custom;
}

/** The language there are texts for: "ja-JP" is "ja". Null when there are none; English fills the gaps of an added language. */
export const matchLocale = (locale, custom) => [locale, String(locale).split(/[-_]/)[0]].find((name) => own(LOCALES, name) || isRecord(custom?.[name])) ?? null;

/** Every text in English, for applications that want to see what `i18nMessages` can replace. */
export const TEXTS = Object.freeze(en);

/** Names in `custom` that no text has. */
export function unknownTexts(custom) {
  if (!isRecord(custom)) return [];
  const tables = isPerLanguage(custom) ? Object.values(custom).filter(isRecord) : [custom];
  return tables.flatMap(Object.keys).filter((name) => !own(en, name));
}

/** @returns {(key: string, values?: object) => string} */
export function createTranslator(locale, custom) {
  const messages = dict([en, MESSAGES[locale] ?? {}, overrides(locale, custom)].flatMap(Object.entries));
  return (key, values = {}) => String(messages[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

/** The name of a language as browsers expect it; undefined (the language of the browser) for one that is made up. */
export function languageTag(locale) {
  try {
    return Intl.getCanonicalLocales(locale.replaceAll('_', '-'))[0];
  } catch {
    return undefined;
  }
}

/** "1月" or "Jan" */
export const monthName = (month, locale) => (locale === 'ja' ? `${month}月` : new Intl.DateTimeFormat(languageTag(locale), { month: 'short' }).format(new Date(2000, month - 1, 1)));
