/** Hand a text file to the person. */
import { h } from './dom.js';

/** Some browsers read the file only after the click has returned. */
const KEEP_FOR = 60_000;

export function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = h('a', { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), KEEP_FOR);
}
