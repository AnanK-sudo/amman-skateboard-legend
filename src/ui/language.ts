import { AR } from './arabic';

export type Language = 'en' | 'ar';

/** Kept apart from the settings, because every module that builds words needs it before they are read */
const KEY = 'anan_skate_language';
const stored = (): Language => { try { return localStorage.getItem(KEY) === 'ar' ? 'ar' : 'en'; } catch { return 'en'; } };

let language: Language = stored();
export const spoken = (): Language => language;

/** The screens are built once, so the page starts over in the other language */
export function speak(next: Language): void {
  try { localStorage.setItem(KEY, next); } catch { return; }
  location.reload();
}

/** Sentences with something in them: "New board: {}" */
const PATTERNS = Object.entries(AR).filter(([en]) => en.includes('{}'))
  .map(([en, ar]) => ({ match: new RegExp(`^${en.split('{}').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('((?:(?![.] ).)+?)')}$`, 's'), ar, said: en.split('{}').join('').length }))
  // No hole reaches over the end of a sentence. The one that says most about the sentence first
  .sort((a, b) => b.said - a.said);

/** Two, three to ten, and the rest are three forms of a word: {n:two|few|many} */
function counted(n: string, [two, few, many]: string[]): string {
  const v = Number(n.replace(/,/g, '')), last = v % 100;
  return v === 2 ? two : `${n} ${last >= 3 && last <= 10 ? few : many}`;
}

/** What to split a list at, when it is not known as a whole */
const SEAMS: [RegExp, string][] = [[/, /, '، '], [/: /, ': '], [/ \/ /, ' / ']];

const known = new Map<string, string>();

/** The Arabic for an English text. What has none stays as it is */
export function toArabic(text: string): string {
  if (!/[A-Za-z]/.test(text)) return text;
  const hit = known.get(text);
  if (hit !== undefined) return hit;
  const core = text.trim(), said = translate(core), out = text.replace(core, () => said);
  if (known.size > 3000) known.clear();
  known.set(text, out);
  return out;
}

function translate(text: string): string {
  const whole = AR[text];
  if (whole !== undefined) return whole;
  if (/^\d+(st|nd|rd|th)$/.test(text)) return text.slice(0, -2);
  // A step of the lesson, "3/8: " and what to do. Before the patterns: some would take the number for part of the sentence
  const step = /^(\d+\/\d+: )(.+)$/s.exec(text);
  if (step) return step[1] + toArabic(step[2]);
  if (text.includes(' + ')) return text.split(' + ').map(toArabic).join(' + ');
  for (const { match, ar } of PATTERNS) {
    const found = match.exec(text);
    if (!found) continue;
    let i = 1;
    return ar.replace(/\{(?:(\d):)?([^}]*)\}/g, (_, at: string | undefined, forms: string) => {
      const part = found[at ? Number(at) : i++] ?? '';
      return forms ? counted(part, forms.split('|')) : toArabic(part);
    });
  }
  const sentences = text.split(/(?<=[.!?]) /);
  if (sentences.length > 1) return sentences.map(toArabic).join(' ');
  if (text.endsWith('.')) return `${toArabic(text.slice(0, -1))}.`;
  for (const [seam, join] of SEAMS) {
    const parts = text.split(seam);
    if (parts.length > 1) return parts.map(toArabic).join(join);
  }
  return text;
}

/** In the language of the player */
export const tr = (text: string): string => (language === 'ar' ? toArabic(text) : text);

/** What a player typed is theirs */
const THEIRS = 'bdi, input, [translate="no"]';

function translateNode(node: Node): void {
  if (node instanceof Text) {
    if (!/[A-Za-z]/.test(node.data) || node.parentElement?.closest(THEIRS)) return;
    const said = toArabic(node.data);
    if (said !== node.data) node.data = said;
    return;
  }
  if (!(node instanceof Element) || node.matches(THEIRS)) return;
  for (const name of ['aria-label', 'title']) {
    const value = node.getAttribute(name);
    if (value) { const said = toArabic(value); if (said !== value) node.setAttribute(name, said); }
  }
  for (const child of node.childNodes) translateNode(child);
}

/** Puts every word that reaches the page into Arabic, before it is seen. The game goes on speaking English inside */
export function startLanguage(root: HTMLElement = document.body): void {
  document.documentElement.lang = language;
  if (language !== 'ar') return;
  translateNode(root);
  new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.type === 'childList') c.addedNodes.forEach(translateNode);
      else translateNode(c.target);
    }
  }).observe(root, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'title'] });
}
