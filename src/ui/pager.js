/** Below the table: how many rows there are, rows per page, and the page buttons. */
import { h, iconButton } from './dom.js';

const PAGES = {
  first: () => 1,
  previous: ({ page }) => page - 1,
  next: ({ page }) => page + 1,
  last: ({ pages }) => pages,
};

export class Pager {
  #view;
  #info = h('span', { class: 'excelike-info', role: 'status' });
  #page = h('span', { class: 'excelike-page' });
  #size;
  #buttons;

  /**
   * @param {object} spec
   * @param {boolean} spec.hasPages false: only the number of rows
   * @param {(page: number) => void} spec.onPage
   * @param {(size: number) => void} spec.onPageSize
   */
  constructor({ hasPages, onPage, onPageSize }) {
    this.#size = h('select', { class: 'excelike-input excelike-page-size', onchange: () => onPageSize(Number(this.#size.value)) });
    this.#buttons = Object.fromEntries(Object.entries(PAGES).map(([name, target]) => [name, iconButton(name, name, { dataset: { page: name }, onclick: () => onPage(target(this.#view)) })]));
    const { first, previous, next, last } = this.#buttons;
    const pages = h('div', { class: 'excelike-pages' }, first, previous, this.#page, next, last);
    this.el = h('div', { class: 'excelike-foot' }, this.#info, ...(hasPages ? [this.#size, pages] : []));
  }

  /**
   * @param {object} view
   * @param {number} view.total rows after filtering
   * @param {number} view.all rows before filtering
   * @param {number} view.page
   * @param {number} view.pages
   * @param {number} view.pageSize
   * @param {{showSizeChanger: boolean, pageSizes: number[], showTotal: Function|null}|null} view.options null: no pages
   */
  render(view, t) {
    this.#view = view;
    const { total, all, page, pages, pageSize, options } = view;
    const isFiltered = total !== all;
    this.el.hidden = !options && !isFiltered;
    const from = total ? (page - 1) * pageSize + 1 : 0;
    const to = Math.min(page * pageSize, total);
    const key = options ? `pagination.info${isFiltered ? 'Filtered' : ''}` : 'pagination.filtered';
    this.#info.textContent = options?.showTotal?.(total, [from, to]) ?? t(key, { from, to, total, all });
    if (!options) return;
    this.#page.textContent = `${page} / ${pages}`;
    this.#page.setAttribute('aria-label', t('pagination.page', { page, pages }));
    this.#size.hidden = !options.showSizeChanger;
    this.#size.setAttribute('aria-label', t('pagination.pageSize'));
    const sizes = [...new Set([...options.pageSizes, pageSize])].sort((a, b) => a - b);
    this.#size.replaceChildren(...sizes.map((size) => h('option', { value: String(size), selected: size === pageSize }, t('pagination.perPage', { size }))));
    for (const [name, element] of Object.entries(this.#buttons)) {
      const label = t(`pagination.${name}`);
      element.title = label;
      element.setAttribute('aria-label', label);
      element.disabled = name === 'first' || name === 'previous' ? page <= 1 : page >= pages;
    }
  }
}
