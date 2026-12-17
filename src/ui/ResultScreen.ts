import { Screen } from './Screen';
import { button, el } from './dom';
import type { RunResult } from '@/progression/ScoreRun';

/** End of a timed run */
export class ResultScreen extends Screen {
  private readonly title = el('h2');
  private readonly score = el('div.result-score');
  private readonly note = el('p');
  private readonly stats = el('div.stats');

  constructor(cb: { onAgain: () => void; onDone: () => void }) {
    super('result', 'Run finished');
    this.setOnBack(cb.onDone);
    const again = button('Go again', cb.onAgain, 'main');
    again.dataset.first = '';
    this.root.append(el('div.panel', null, this.title, this.score, this.note, el('h3', null, 'This run'), this.stats, again, button('Keep skating', cb.onDone)));
  }

  /** best: the record before this run, 0 for none */
  open(zone: string, r: RunResult, best: number): void {
    const n = (v: number) => v.toLocaleString('en');
    this.title.textContent = zone;
    this.score.textContent = n(r.score);
    this.note.textContent = r.score <= best ? `Your best here is ${n(best)}.` : best > 0 ? `New best here. It was ${n(best)}.` : 'First score on the board here.';
    this.stats.replaceChildren(...([['Best combo', r.bestCombo], ['Tricks', r.tricks], ['Bails', r.bails]] as const).map(([label, v]) => el('div', null, el('b', null, n(v)), label)));
    this.forgetFocus();
    this.show();
  }
}
