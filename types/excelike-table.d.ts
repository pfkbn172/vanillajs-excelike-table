/** Type definitions of vanillajs-excelike-table 3. The build derives the CommonJS version from this file. */

type Row = Record<string, any>;

type SortDirection = 'asc' | 'desc';
type FontSize = 'smallest' | 'small' | 'medium' | 'large' | 'largest';
type CellPadding = 'narrow' | 'standard' | 'wide';
type ThemeName = 'classic' | 'modern' | 'professional' | 'ocean' | 'dark' | 'subtle' | 'vibrant' | 'nature';
/** 'en' and 'ja' are included. Others need texts in `i18nMessages`. */
type Locale = 'en' | 'ja' | (string & {});
type MenuItem = 'clearFilters' | 'columns' | 'rules' | 'csv' | 'wrapText' | 'fontSize' | 'cellPadding' | 'theme' | 'language' | 'reset';
type RuleOperator = 'equals' | 'not-equals' | 'greater' | 'greater-equal' | 'less' | 'less-equal' | 'contains' | 'not-contains';

/** The key of a column, or a property of the row type. */
type ColumnKey<T extends object> = (keyof T & string) | (string & {});

/** A blank cell (null, undefined or '') is written as null in the lists. */
type Filter =
  | { include: unknown[] }
  | { exclude: unknown[] }
  | { min?: number | string | null; max?: number | string | null; blanks?: boolean }
  | { from?: string | Date | null; to?: string | Date | null; blanks?: boolean };

interface Sort {
  column: string;
  direction?: SortDirection;
}

/** Conditional formatting. The first matching rule in the list wins. */
interface Rule {
  id?: string;
  name?: string;
  column: string;
  /** Default: 'equals' */
  operator?: RuleOperator;
  value: string | number | boolean | Date;
  /** How to compare. Default: the type of the column. */
  dataType?: 'text' | 'number' | 'date';
  /** Default: 'cell' */
  applyTo?: 'cell' | 'row';
  /** Colours are written as #rrggbb. Without a text colour, a readable one is chosen. */
  format: { backgroundColor?: string; textColor?: string; bold?: boolean; italic?: boolean; underline?: boolean };
}

/** Everything a person can change. */
interface TableState {
  sort: Required<Sort> | null;
  /** A list of values, or one of the other forms of `Filter`. */
  filters: Record<string, unknown[] | Filter>;
  /** Column widths in px that a person has chosen. */
  widths: Record<string, number>;
  pinned: string[];
  hidden: string[];
  pageSize: number;
  fontSize: FontSize;
  cellPadding: CellPadding;
  wrapText: boolean;
  locale: Locale;
  theme: ThemeName;
  rules: Rule[];
  page: number;
}

type StateField = Exclude<keyof TableState, 'page'>;

type StateChanges = Partial<Omit<TableState, 'sort'>> & { sort?: Sort | null };

interface Column<T extends object = Row> {
  /** Unique id. Required unless `dataIndex` is given. */
  key?: string;
  /** Property of the row that holds the value. Default: `key` */
  dataIndex?: keyof T & string;
  /** Text in the header. Default: `key` */
  title?: string;
  /** Width in px. Without one the column starts at 150 px and takes its share of the free space. */
  width?: number;
  /** Share the free space of the container. Default: true for columns without `width` */
  grow?: boolean;
  /** Default: decided from the values */
  type?: 'text' | 'number' | 'date' | 'boolean';
  /** 'text' offers only the list of values; 'range' opens the range first. */
  filterType?: 'text' | 'number' | 'range' | 'date-hierarchy';
  /** Default: right for numbers, otherwise left */
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  filterable?: boolean;
  resizable?: boolean;
  /** false: people cannot hide this column */
  hideable?: boolean;
  /** Start pinned to the left */
  pinned?: boolean;
  /** Start hidden */
  hidden?: boolean;
  /** The text to show. Safe for any data. */
  format?: (value: any, row: T, locale: Locale) => string | number | null | undefined;
  /**
   * An element, or a string of HTML. Escape data from people yourself, or use `format`.
   * With both, the cell shows `render`; the filter list and the CSV file use the text of `format`.
   */
  render?: (value: any, row: T) => Node | string | number | null | undefined;
  /** What goes into the CSV file; false leaves the column out. Default: numbers and dates as data, everything else as shown */
  csvValue?: ((value: any, row: T) => unknown) | false;
  /** Compares two rows for ascending order; descending swaps `a` and `b`. */
  sorter?: (a: T, b: T, direction: 'asc' | 'desc') => number;
  /** Decides whether a row belongs to a value chosen in the filter. */
  onFilter?: (value: any, row: T) => boolean;
}

interface Pagination {
  /** Default: 10 */
  pageSize?: number;
  /** Let people choose the rows per page. Default: true */
  showSizeChanger?: boolean;
  /** The sizes to choose from. Default: [10, 20, 50, 100] */
  pageSizes?: number[];
  /** Page to start on. Default: 1 */
  current?: number;
  showTotal?: (total: number, range: [from: number, to: number]) => string;
}

/**
 * Where settings are kept. Every method may return its result or a promise. When something goes
 * wrong, throw or reject: then nothing is saved over settings that could not be read.
 */
interface StorageAdapter {
  /** What was saved under this key, or null when there is nothing. */
  load(key: string): unknown;
  save(key: string, settings: any): boolean | void | Promise<boolean | void>;
  remove(key: string): unknown;
  isAvailable?(): boolean;
}

interface Options<T extends object = Row> {
  data?: T[] | null;
  /** Default: one column per key in the data */
  columns?: Array<Column<T> | (keyof T & string)> | null;
  /** Written to `data-row-key` of each row. Default: 'id' */
  rowKey?: (keyof T & string) | ((row: T) => string | number | null | undefined);
  /** false: all rows on one page */
  pagination?: Pagination | boolean;

  /** What people can do. A column can say otherwise. Default: true */
  sortable?: boolean;
  filterable?: boolean;
  resizable?: boolean;
  /** Items of the settings menu, in this order. false: no menu. Default: all */
  menu?: boolean | MenuItem[];

  /** How the table starts. Settings saved by the person win. */
  sort?: Sort | null;
  filters?: Record<string, unknown[] | Filter> | null;
  rules?: Rule[];
  theme?: ThemeName;
  fontSize?: FontSize;
  cellPadding?: CellPadding;
  wrapText?: boolean;
  locale?: Locale;

  bordered?: boolean;
  /** Stretch columns to the width of the container until a person resizes one. Default: true */
  fillWidth?: boolean;
  /** Height at which the rows scroll under the header: px, or any CSS length */
  maxHeight?: number | string | null;
  loading?: boolean;

  /** Name under which settings are saved. Recommended. Default: the path of the page and the id of the container */
  tableId?: string;
  /** Remember what people change; a list limits it to these parts. Default: true */
  persistSettings?: boolean | StateField[];
  /** Default: localStorage */
  storageAdapter?: StorageAdapter;

  /** Other words for any text: { key: text }, or { locale: { key: text } } */
  i18nMessages?: Record<string, string> | Record<string, Record<string, string>>;
  /** Show values as HTML instead of text. Only for data you trust. Default: false */
  renderCellHTML?: boolean;
  /** Runs after every change by a person or by setState(), with the names of what changed. */
  onChange?: (state: TableState, changed: Array<keyof TableState>) => void;
  /** @deprecated use `cellPadding` */
  size?: 'small' | 'middle' | 'large';
}

interface ExportCSVOptions {
  /** Default: `<tableId>.csv` */
  filename?: string;
  /** Start a download. Default: true */
  download?: boolean;
  /** Mark the file as UTF-8 so that Excel reads it correctly. Default: true */
  bom?: boolean;
}

declare class ExceLikeTable<T extends object = Row> {
  /** @param container an element, or a CSS selector that finds one */
  constructor(container: string | Element, options?: Options<T>);

  /** Resolves when saved settings have been applied. With localStorage they are applied at once. */
  readonly ready: Promise<this>;

  /** A copy of all rows */
  getData(): T[];
  setData(data: T[] | null): void;
  /** Same as setData */
  updateData(data: T[] | null): void;
  /** A copy of the rows that pass the filters, in the order shown, from all pages */
  getFilteredData(): T[];
  setColumns(columns: Array<Column<T> | (keyof T & string)> | null): void;

  getState(): TableState;
  /** Change any part of the state. Throws a TypeError if a value is not valid. */
  setState(changes: StateChanges): void;
  /** Sort by a column; null returns to the order of the data. */
  sort(column: ColumnKey<T> | null, direction?: SortDirection | null): void;
  getFilters(): Record<string, unknown[] | Filter>;
  /** Replace all filters. */
  setFilters(filters: Record<string, unknown[] | Filter> | null): void;
  clearFilters(): void;
  /** Same as clearFilters */
  clearAllFilters(): void;
  getRules(): Array<Required<Pick<Rule, 'id' | 'operator' | 'applyTo'>> & Rule>;
  setRules(rules: Rule[]): void;
  setFontSize(size: FontSize): void;
  setCellPadding(padding: CellPadding): void;
  setLanguage(locale: Locale): void;
  applyTheme(theme: ThemeName): void;
  setLoading(loading: boolean): void;

  /** Save now. Not needed unless `persistSettings` is false. */
  saveSettings(): Promise<boolean>;
  loadSettings(): Promise<boolean>;
  /** Forget what was saved and return to the options. */
  clearSettings(): Promise<boolean>;

  showColumnSettings(): void;
  showConditionalFormatting(): void;
  /** The rows that pass the filters, in the order shown, from all pages. Returns the CSV text. */
  exportCSV(options?: ExportCSVOptions): string;
  destroy(): void;
}

/** Shortcuts for common columns. Each returns an ordinary column definition. */
declare const ColumnHelpers: {
  text<T extends object = any>(key: string, title: string, options?: Column<T>): Column<T>;
  number<T extends object = any>(key: string, title: string, options?: Column<T> & { currency?: string }): Column<T>;
  date<T extends object = any>(key: string, title: string, options?: Column<T>): Column<T>;
  /** `colors` is { value: any CSS colour } */
  status<T extends object = any>(key: string, title: string, colors?: Record<string, string>, options?: Column<T>): Column<T>;
  /** Buttons in every row. The column has the key 'actions': give a second one its own in `options`. */
  actions<T extends object = any>(title: string, actions: Array<{ key: string; label: string; onClick?: (row: T) => void }>, options?: Column<T>): Column<T>;
};

/** The values the options accept, for applications that build their own settings screen. */
declare const TABLE_CONFIG: Readonly<{
  THEMES: ThemeName[];
  FONT_SIZES: FontSize[];
  CELL_PADDINGS: CellPadding[];
  MENU_ITEMS: MenuItem[];
  STATE_FIELDS: StateField[];
  OPERATORS: RuleOperator[];
  LOCALES: Locale[];
  /** Every text in English, by the key that `i18nMessages` uses. */
  TEXTS: Readonly<Record<string, string>>;
  MIN_COLUMN_WIDTH: number;
  MAX_RULES: number;
}>;

export {
  ExceLikeTable as default,
  ColumnHelpers,
  TABLE_CONFIG,
  type Options as ExceLikeTableOptions,
  type Column as ExceLikeTableColumn,
  type Pagination as PaginationOptions,
  type StorageAdapter as TableStorageAdapter,
  type CellPadding,
  type ExportCSVOptions,
  type Filter,
  type FontSize,
  type Locale,
  type MenuItem,
  type Rule,
  type RuleOperator,
  type Sort,
  type SortDirection,
  type StateChanges,
  type StateField,
  type TableState,
  type ThemeName,
};
