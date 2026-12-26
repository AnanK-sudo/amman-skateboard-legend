import { Screen } from './Screen';
import { jd } from './CoffeeHud';
import { button, el } from './dom';
import { medalBadge } from './boardText';
import { MEDALS, MEDAL_NAMES } from '@/progression/boards/medals';
import { WAGES, type ShiftResult } from '@/progression/coffee/CoffeeShift';

/** End of a coffee shift: what it earned, and the best one so far */
export class ShiftScreen extends Screen {
  private readonly score = el('div.result-score.wages');
  private readonly medal = el('div.result-medal');
  private readonly note = el('p.result-place');
  private readonly list = el('p.shift-best');
  private readonly stats = el('div.stats');

  constructor(cb: { onAgain: () => void; onDone: () => void }) {
    super('result', 'Shift over');
    this.setOnBack(cb.onDone);
    const again = button('Another shift', cb.onAgain, 'main');
    again.dataset.first = '';
    this.root.append(el('div.panel', null, el('div.result-head', null, el('h2', null, 'Shift over'), this.score, this.medal), el('div', null, this.note, this.stats, this.list), el('div.result-go', null, again, button('Keep skating', cb.onDone))));
  }

  /** best: the most a shift earned before this one. top: the best few, this one among them if it made it */
  open(r: ShiftResult, best: number, top: number[]): void {
    const won = WAGES.filter((w) => r.earned >= w).length, next = WAGES[won];
    this.medal.replaceChildren(...(won ? [medalBadge(MEDALS[won - 1])] : []), next === undefined ? 'Nothing above it' : `${jd(next - r.earned)} to ${MEDAL_NAMES[MEDALS[won]]}`);
    this.list.textContent = top.length > 1 ? `Best shifts: ${top.map(jd).join(', ')}` : '';
    this.score.textContent = jd(r.earned);
    this.note.textContent = r.deliveries === 0 ? 'Nothing delivered. The arrow at the top points the way.' : r.earned > best ? (best > 0 ? `Your best shift. It was ${jd(best)}.` : 'Your first wages.') : `Your best shift is ${jd(best)}.`;
    this.stats.replaceChildren(...([['Delivered', r.deliveries], ['Still hot', r.hot], ['Full trays', r.full], ['Cups spilled', r.spilled], ['Tips', jd(r.tips)]] as const).map(([label, value]) => el('div', null, el('b', null, String(value)), label)));
    this.forgetFocus();
    this.show();
  }
}
