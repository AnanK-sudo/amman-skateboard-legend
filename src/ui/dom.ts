import { tr } from './language';

type Child = Node | string | null;

/** el('div.card.big', { onclick }, 'text', child) */
export function el<K extends keyof HTMLElementTagNameMap>(spec: K | `${K}.${string}`, props: Partial<HTMLElementTagNameMap[K]> | null = null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag) as HTMLElementTagNameMap[K];
  if (classes.length) node.className = classes.join(' ');
  if (props) Object.assign(node, props);
  node.append(...children.filter((c): c is Node | string => c !== null));
  return node;
}

export const button = (label: string, onclick: () => void, cls = ''): HTMLButtonElement =>
  el(`button.btn${cls ? `.${cls}` : ''}` as 'button', { onclick, type: 'button' }, label);

/** What to call a key on the player's device, when it is not the keyboard name */
export const keyNames = new Map<string, string>();

/** "(K)" and "(S + J)" in a sentence become what those keys are called here */
export const sayKeys = (text: string): string => tr(text).replace(/\([^)]*\)/g, (part) => part.replace(/\b(?:[KFJWASD]|Shift)\b/g, (k) => tr(keyNames.get(k) ?? k)));

/** Chips that show one part of a long panel at a time. A part is a heading and everything up to the next one */
export function partChips(parts: { name: string; nodes: Element[] }[]): HTMLDivElement {
  const chips = parts.map((p, i) => el('button.chip', { type: 'button', onclick: () => pick(i) }, p.name));
  const pick = (at: number) => parts.forEach((p, i) => {
    chips[i].setAttribute('aria-pressed', String(i === at));
    for (const n of p.nodes) n.classList.toggle('other-part', i !== at);
  });
  pick(0);
  return el('div.row.parts', null, ...chips);
}

/** "[J] flip" becomes a key cap and text */
export function withKeys(text: string): (Node | string)[] {
  return tr(text).split(/(\[[^\]]+\])/).filter(Boolean).map((part) => part.startsWith('[') ? keyCap(part.slice(1, -1)) : part);
}

function keyCap(key: string): HTMLElement {
  const cap = el('kbd', null, keyNames.get(key) ?? key);
  cap.dataset.key = key;
  return cap;
}

/** The player went from keyboard to gamepad or back: every key cap on the page takes its new name. Null for the keys' own */
export function nameKeys(names: Record<string, string> | null): void {
  keyNames.clear();
  for (const [k, v] of Object.entries(names ?? {})) keyNames.set(k, v);
  for (const cap of document.querySelectorAll<HTMLElement>('kbd[data-key]')) cap.textContent = tr(keyNames.get(cap.dataset.key!) ?? cap.dataset.key!);
}
