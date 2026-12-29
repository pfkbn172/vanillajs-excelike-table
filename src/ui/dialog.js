/** A dialog in the middle of the screen, on top of everything (native <dialog>). */
import { button, h, iconButton, isEnter, uniqueId } from './dom.js';

/**
 * @param {object} spec
 * @param {HTMLElement} spec.root the table, so that the dialog has its colours and font size
 * @param {string} spec.title
 * @param {Node[]} spec.body
 * @param {{label: string, primary?: boolean, run?: () => boolean|void}[]} spec.actions return false to keep it open
 * @param {string} spec.closeLabel
 * @param {string} spec.name shown as data-dialog, for styles and tests
 * @param {() => void} [spec.onClose]
 * @returns {{el: HTMLDialogElement, actions: HTMLButtonElement[], close: () => void}}
 */
export function openDialog({ root, title, body, actions, closeLabel, name, onClose }) {
  const titleId = uniqueId('title');
  const returnTo = root.getRootNode().activeElement;
  const close = () => {
    if (!el.isConnected) return;
    el.close?.();
    el.remove();
    if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
    onClose?.();
  };
  const press = ({ run }) => { if (run?.() !== false) close(); };
  const buttons = actions.map((action) => button(action.label, { class: `excelike-btn${action.primary ? ' is-primary' : ''}`, onclick: () => press(action) }));
  const primary = buttons.find((element) => element.classList.contains('is-primary'));
  const el = h('dialog', { class: 'excelike-dialog', 'aria-labelledby': titleId, dataset: { dialog: name } },
    h('div', { class: 'excelike-dialog-panel' },
      h('div', { class: 'excelike-dialog-head' }, h('h2', { class: 'excelike-dialog-title', id: titleId }, title), iconButton('close', closeLabel, { onclick: close })),
      h('div', { class: 'excelike-dialog-body' }, body),
      h('div', { class: 'excelike-dialog-foot' }, buttons)));
  el.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  // Close when a press outside is over, not when it starts: on a touch screen the rest of the press would reach the page.
  let pressed = null;
  el.addEventListener('pointerdown', ({ target }) => { pressed = target; });
  el.addEventListener('click', ({ target }) => { if (target === el && pressed === el) close(); });
  el.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (!isEnter(event) || !event.target.matches('input, select')) return;
    event.preventDefault();
    if (event.target.matches('input') && !primary?.disabled) primary?.click();
  });
  root.append(el);
  if (el.showModal) el.showModal();
  else el.setAttribute('open', '');
  return { el, actions: buttons, close };
}
