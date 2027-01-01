import { Screen } from './Screen';
import { dailyText, num } from './boardText';
import { button, el } from './dom';
import type { ZoneChoice } from './MainMenu';
import { MEDALS, MEDAL_NAMES, targetsOf } from '@/progression/boards/medals';
import { dayOf } from '@/progression/boards/ammanDate';
import type { DailyPlan } from '@/progression/boards/daily';
import { WAGES } from '@/progression/coffee/CoffeeShift';
import { jd } from './CoffeeHud';
import { boardKey } from '@/progression/boards/RunBoards';
import { BOARD_SIZE, SHIFT_ZONE, type LeaderboardStore, type Mode, type Period, type Row } from '@/progression/boards/types';

export interface BoardsMenuSource {
  store: LeaderboardStore;
  /** Where the player is: the board that is open first */
  here: () => string;
  today: () => DailyPlan;
  riderName: (id: string) => string;
}

const MODES: [Mode, string][] = [['run', 'Two-minute run'], ['combo', 'Combo'], ['shift', 'Coffee shift'], ['daily', 'Daily run']];
const PERIODS: [Period, string][] = [['day', 'Today'], ['week', 'This week'], ['all', 'All time']];

/** The top ten of every board */
export class BoardsMenu extends Screen {
  private readonly picks: { zone: string; mode: Mode; period: Period } = { zone: '', mode: 'run', period: 'all' };
  private readonly rows: { zone: HTMLElement; mode: HTMLElement; period: HTMLElement };
  private readonly note = el('p.board-note');
  private readonly body = el('tbody');
  /** Counts the boards asked for, so a slow answer does not replace a newer one */
  private asked = 0;

  constructor(private readonly zones: ZoneChoice[], private readonly source: BoardsMenuSource, onDone: () => void) {
    super('boards', 'Boards');
    this.setOnBack(onDone);
    this.rows = {
      zone: this.choice('zone', 'Part of town', zones.map((z) => [z.id, z.name])),
      mode: this.choice('mode', 'Kind of score', MODES),
      period: this.choice('period', 'Since when', PERIODS),
    };
    const heads = ['', 'Tag', 'Rider', 'Score', 'Date'].map((h, i) => el('th', { scope: 'col' }, h || el('span', { ariaLabel: 'Rank' }, i === 0 ? '#' : '')));
    this.root.append(el('div.panel.wide', null,
      el('div.board-picks', null, el('h2', null, 'Boards'), this.rows.mode, this.rows.zone, this.rows.period),
      el('div.board-list', null, this.note, el('table.board', null, el('thead', null, el('tr', null, ...heads)), this.body)),
      el('div.spacer'),
      button('Done', onDone),
    ));
  }

  override show(): void {
    this.picks.zone = this.source.here();
    this.forgetFocus();
    void this.refresh();
    super.show();
  }

  private choice<K extends 'zone' | 'mode' | 'period'>(kind: K, label: string, options: [(typeof this.picks)[K], string][]): HTMLElement {
    const row = el('div.row', null, ...options.map(([value, text]) => {
      const chip = el('button.chip', { type: 'button', onclick: () => { this.picks[kind] = value; void this.refresh(); } }, text);
      chip.dataset.value = value;
      return chip;
    }));
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    return row;
  }

  private async refresh(): Promise<void> {
    const { mode } = this.picks, daily = mode === 'daily', shift = mode === 'shift', plan = daily ? this.source.today() : null;
    const zone = plan?.zone ?? (shift ? SHIFT_ZONE : this.picks.zone), period = daily ? 'day' : this.picks.period;
    for (const kind of ['zone', 'mode', 'period'] as const) for (const c of this.rows[kind].children) c.setAttribute('aria-pressed', String((c as HTMLElement).dataset.value === this.picks[kind]));
    // One daily board a day: its part of town is not a choice
    this.rows.zone.hidden = daily || shift;
    this.rows.period.hidden = daily;
    this.note.textContent = plan ? dailyText(this.zones.find((z) => z.id === zone)?.name ?? zone, plan)
      : shift ? MEDALS.map((m, i) => `${MEDAL_NAMES[m]} JD ${WAGES[i]}`).join(', ')
      : mode === 'run' ? MEDALS.map((m, i) => `${MEDAL_NAMES[m]} ${num(targetsOf(zone)[i])}`).join(', ')
      : 'The best single combo of each time you skated.';
    const mine = ++this.asked;
    const rows = await this.source.store.top(boardKey(zone, mode, period), BOARD_SIZE).catch(() => null);
    if (mine !== this.asked) return;
    this.body.replaceChildren(...(rows?.length ? rows.map((r) => this.row(r, shift ? (v) => jd(v / 100) : num)) : [el('tr', null, el('td', { colSpan: 5 }, rows ? 'Nobody yet.' : 'The board did not answer.'))]));
  }

  private row(r: Row, say: (v: number) => string): HTMLElement {
    const tr = el('tr', null,
      el('td', null, String(r.rank)), el('td', null, r.house ? r.name : el('bdi', null, r.name)), el('td', null, r.house ? 'House score' : this.source.riderName(r.rider)),
      el('td', null, say(r.score)), el('td', null, r.house ? '' : r.date ? dayOf(r.date) : 'Earlier'));
    tr.className = r.mine ? 'mine' : r.house ? 'house' : '';
    return tr;
  }
}
