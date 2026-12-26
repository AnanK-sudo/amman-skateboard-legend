import { Screen } from './Screen';
import { beatText, medalBadge, num, placeText, toNextMedal } from './boardText';
import { button, el } from './dom';
import { randomTag, normaliseTag } from '@/progression/boards/tag';
import type { MedalStanding } from '@/progression/boards/medals';
import type { RunPlace } from '@/progression/boards/RunBoards';
import type { RunResult } from '@/progression/ScoreRun';

export interface ResultCallbacks {
  onAgain: () => void;
  onDone: () => void;
  /** Takes what was typed and returns the tag as kept */
  onTag: (text: string) => Promise<string>;
}

/** End of a timed run. The score is on the board already, under the remembered tag; changing the tag is extra */
export class ResultScreen extends Screen {
  private readonly title = el('h2');
  private readonly score = el('div.result-score');
  private readonly medal = el('div.result-medal');
  private readonly place = el('p.result-place');
  private readonly beat = el('p');
  private readonly stats = el('div.stats');
  private readonly tag = el('input.tag-input', { type: 'text', autocomplete: 'off', spellcheck: false, dir: 'auto' });
  private readonly tagRow: HTMLElement;
  private readonly again: HTMLButtonElement;
  private result: RunResult = { score: 0, bestCombo: 0, tricks: 0, bails: 0 };
  private daily = false;
  /** The tag the board has */
  private kept = '';

  constructor(private readonly cb: ResultCallbacks) {
    super('result', 'Run finished');
    this.setOnBack(cb.onDone);
    this.again = button('Go again', cb.onAgain, 'main');
    this.again.dataset.first = '';
    this.tag.setAttribute('aria-label', 'Your tag on the board');
    this.tag.setAttribute('autocapitalize', 'characters');
    this.tag.setAttribute('enterkeyhint', 'done');
    this.tag.addEventListener('keydown', this.onTagKey);
    this.tag.addEventListener('input', (e) => { if (!(e as InputEvent).isComposing) this.clean(); });
    this.tag.addEventListener('compositionend', () => this.clean());
    this.tag.addEventListener('blur', () => { void this.keep(this.tag.value); });
    // A pad has no letters: this one offers it other tags
    const other = el('button.chip', { type: 'button', onclick: () => { void this.keep(randomTag()); } }, 'Another tag');
    this.tagRow = el('div.row.tag-row', null, el('span', null, 'On the board as'), this.tag, other);
    this.root.append(el('div.panel', null,
      el('div.result-head', null, this.title, this.score, this.medal),
      el('div', null, this.place, this.beat, this.stats, this.tagRow),
      el('div.result-go', null, this.again, button('Keep skating', cb.onDone)),
    ));
  }

  /** medal: null for a daily run, which has none */
  open(title: string, r: RunResult, medal: MedalStanding | null): void {
    this.result = r;
    this.daily = !medal;
    this.title.textContent = title;
    this.score.textContent = num(r.score);
    this.medal.hidden = !medal;
    if (medal) this.medal.replaceChildren(...(medal.medal ? [medalBadge(medal.medal)] : []), toNextMedal(medal));
    // It has to reach the board first
    this.place.textContent = 'Handing it in.';
    this.beat.textContent = '';
    this.tagRow.hidden = true;
    this.stats.replaceChildren(...([['Best combo', r.bestCombo], ['Tricks', r.tricks], ['Bails', r.bails]] as const).map(([label, v]) => el('div', null, el('b', null, num(v)), label)));
    this.forgetFocus();
    this.show();
  }

  /** Where it landed, once the board has answered */
  setPlace(p: RunPlace, tag: string): void {
    if (!this.isVisible) return;
    this.place.textContent = placeText(p);
    this.beat.textContent = beatText(this.result.score, this.result.bestCombo, p.before, this.daily);
    this.kept = this.tag.value = tag;
    this.tagRow.hidden = !p.made;
  }

  /** Letters belong to the field. Only up, down, Tab and Escape leave it */
  private onTagKey = (e: KeyboardEvent): void => {
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') return;
    e.stopPropagation();
    if (e.isComposing || (e.code !== 'Enter' && e.key !== 'Enter' && e.code !== 'Escape')) return;
    // Or the same press would go on to push the button
    e.preventDefault();
    if (e.code === 'Escape') this.tag.value = this.kept;
    this.again.focus();
  };

  private clean(): void {
    const tag = normaliseTag(this.tag.value);
    if (tag !== this.tag.value) this.tag.value = tag;
  }

  private async keep(text: string): Promise<void> {
    if (normaliseTag(text) !== this.kept) this.kept = await this.cb.onTag(text).catch(() => this.kept);
    if (document.activeElement !== this.tag) this.tag.value = this.kept;
  }
}
