import { el } from './dom';
import { WORD } from '@/progression/runGoals/LetterHunt';

export interface SpotLine {
  name: string;
  /** null: the player's own */
  holder: string | null;
  /** To beat */
  target: number;
  /** What the open combo is worth here */
  now: number;
}

/** Top middle of the screen: the five letters under the clock in a run, the spot under the wheels outside one */
export class GoalsHud {
  private readonly slots = WORD.map((l) => el('i', null, l));
  private readonly letters = el('div.hud-letters', null, ...this.slots);
  private readonly spot = el('div.hud-spot');
  private written = '';

  constructor(parent: Element | null = document.querySelector('#hud .hud-top')) {
    this.letters.hidden = this.spot.hidden = true;
    parent?.append(this.letters, this.spot);
  }

  /** null hides them */
  setLetters(got: readonly boolean[] | null): void {
    this.letters.hidden = !got;
    this.slots.forEach((s, i) => s.classList.toggle('on', got?.[i] ?? false));
  }

  setSpot(line: SpotLine | null): void {
    const key = line ? JSON.stringify(line) : '';
    if (key === this.written) return;
    this.written = key;
    this.spot.hidden = !line;
    if (!line) return;
    const n = (v: number) => v.toLocaleString('en');
    this.spot.replaceChildren(
      // A real space and no margin: in Arabic the margin of an element is not on the side its text is read to
      el('b', null, line.name), ' ',
      line.holder ? `${line.holder} has it with ${n(line.target)}` : `Yours with ${n(line.target)}`,
      ' ', line.now > 0 ? el('em', null, n(line.now)) : '',
    );
    this.spot.classList.toggle('beaten', line.now > line.target);
  }
}
