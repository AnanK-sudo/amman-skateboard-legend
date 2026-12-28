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

/** "(K)" in a sentence becomes what that key is called here */
export const sayKeys = (text: string): string => text.replace(/\(([KFJ])(?=[ )])/g, (_, k: string) => `(${keyNames.get(k) ?? k}`);

/** "[J] flip" becomes a key cap and text */
export function withKeys(text: string): (Node | string)[] {
  return text.split(/(\[[^\]]+\])/).filter(Boolean).map((part) => part.startsWith('[') ? el('kbd', null, keyNames.get(part.slice(1, -1)) ?? part.slice(1, -1)) : part);
}
