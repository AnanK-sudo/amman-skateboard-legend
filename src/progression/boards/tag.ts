import { pick } from './random';

export const TAG_LENGTH = 8;
const KEY = 'anan_skate_tag';

/** Parts of Amman for a tag nobody typed, short enough for two digits after them */
const PLACES = ['ABDOUN', 'BALAD', 'MARKA', 'KHALDA', 'HASHMI', 'NUZHA', 'ABDALI', 'QUSOUR', 'NAZZAL', 'WEIBDE'];

/** Letters or digits, Latin or Arabic. Modifier letters are left out: tatweel is one */
const ALLOWED = /^(?:[\p{Lu}\p{Ll}\p{Lo}]|[0-9\u0660-\u0669\u06f0-\u06f9])$/u;
const SCRIPT = /^[\p{Script=Latin}\p{Script=Arabic}0-9\u0660-\u0669]$/u;

/** What is left of the text as a tag; may be empty. Marks, joiners and direction controls all go */
export function normaliseTag(text: string): string {
  return [...text.normalize('NFKC').toUpperCase()].filter((c) => ALLOWED.test(c) && SCRIPT.test(c)).slice(0, TAG_LENGTH).join('');
}

export function randomTag(random: () => number = Math.random): string {
  return `${pick(PLACES, random)}${10 + Math.floor(random() * 90)}`;
}

/** The player's tag, remembered. There always is one, so nobody has to type */
export class TagMemory {
  private tag = '';

  get value(): string {
    if (!this.tag) {
      try { this.tag = normaliseTag(localStorage.getItem(KEY) ?? ''); } catch { /* none kept */ }
      if (!this.tag) this.set(randomTag());
    }
    return this.tag;
  }

  /** Returns the tag as kept; text with nothing usable in it changes nothing */
  set(text: string): string {
    const tag = normaliseTag(text);
    if (!tag) return this.value;
    this.tag = tag;
    try { localStorage.setItem(KEY, tag); } catch { /* it lasts until the page closes */ }
    return tag;
  }
}
