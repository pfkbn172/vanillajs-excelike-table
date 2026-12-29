/** The ⚙️ menu. Choices open below their heading, so it works the same with a mouse, a finger and the keyboard. */
import { h, icon, iconButton } from './dom.js';
import { Popup } from './popup.js';

/**
 * @typedef {object} MenuItem
 * @property {string} id
 * @property {string} label
 * @property {() => void} [run] for a command
 * @property {boolean} [disabled]
 * @property {{value: any, label: string}[]} [choices] for a setting
 * @property {any} [current] the choice in effect; true/false for a switch
 * @property {(value: any) => void} [choose]
 */

export class Menu {
  #root;
  #items;
  #button;
  #popup = null;
  #label;

  /** @param {() => MenuItem[]} items asked each time the menu opens */
  constructor({ root, label, items }) {
    this.#root = root;
    this.#items = items;
    this.#button = iconButton('settings', label, { class: 'excelike-icon-btn excelike-menu-btn', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => this.#toggle() });
    this.#label = label;
    this.el = h('div', { class: 'excelike-bar' }, this.#button);
  }

  set label(label) {
    this.#label = label;
    this.#button.title = label;
    this.#button.setAttribute('aria-label', label);
  }

  close() {
    this.#popup?.close({ refocus: false });
  }

  #toggle() {
    if (this.#popup) {
      this.#popup.close();
      return;
    }
    this.#popup = new Popup({
      root: this.#root, button: this.#button, anchor: this.#button, onClose: () => { this.#popup = null; },
      class: 'excelike-popup excelike-menu', role: 'menu', 'aria-label': this.#label, onkeydown: (event) => this.#move(event),
    }, this.#items().map((item) => (item.choices ? this.#group(item) : this.#command(item))));
    this.#popup.el.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }

  #run(action) {
    this.#popup.close();
    action();
  }

  #command({ id, label, run, disabled, current, choose }) {
    const isSwitch = typeof current === 'boolean';
    return h('button', {
      class: 'excelike-item', role: isSwitch ? 'menuitemcheckbox' : 'menuitem', 'aria-checked': isSwitch ? String(current) : null, tabindex: '-1', disabled, dataset: { action: id },
      onclick: () => this.#run(isSwitch ? () => choose(!current) : run),
    }, h('span', { class: 'excelike-item-label' }, label), current === true && icon('check'));
  }

  #group({ id, label, choices, current, choose }) {
    const list = h('div', { class: 'excelike-choices', role: 'group', 'aria-label': label, hidden: true }, choices.map(({ value, label: text }) => h('button', {
      class: 'excelike-item', role: 'menuitemradio', 'aria-checked': String(value === current), tabindex: '-1', dataset: { value },
      onclick: () => this.#run(() => choose(value)),
    }, h('span', { class: 'excelike-item-label' }, text), value === current && icon('check'))));
    const head = h('button', {
      class: 'excelike-item', role: 'menuitem', 'aria-haspopup': 'true', 'aria-expanded': 'false', tabindex: '-1', dataset: { action: id },
      onclick: () => {
        list.hidden = !list.hidden;
        head.setAttribute('aria-expanded', String(!list.hidden));
        this.#popup.place();
        if (!list.hidden) list.scrollIntoView({ block: 'nearest' });
      },
    }, h('span', { class: 'excelike-item-label' }, label), h('span', { class: 'excelike-item-current' }, choices.find(({ value }) => value === current)?.label ?? ''), icon('next'));
    return [head, list];
  }

  #move(event) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const edge = { Home: 0, End: -1 }[event.key];
    if (step === undefined && edge === undefined) return;
    event.preventDefault();
    const items = [...this.#popup.el.querySelectorAll('button:not(:disabled)')].filter((item) => item.getClientRects().length);
    const at = items.indexOf(event.target);
    items[edge === undefined ? (at + step + items.length) % items.length : (edge + items.length) % items.length].focus();
  }
}
