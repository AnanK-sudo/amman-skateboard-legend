import { Screen } from './Screen';
import { button, el } from './dom';
import { speak, spoken } from './language';
import { dailyText, num, recordText } from './boardText';
import { MEDAL_NAMES } from '@/progression/boards/medals';
import type { DailyPlan } from '@/progression/boards/daily';
import type { ZoneRecord } from '@/progression/boards/RunBoards';

export interface ZoneChoice { id: string; name: string }

export interface MainMenuCallbacks {
  onPlay: () => void;
  onRun: () => void;
  onDaily: () => void;
  onShift: () => void;
  onFriend: () => void;
  onBoards: () => void;
  onGoals: () => void;
  onCustomize: () => void;
  onShop: () => void;
  onTricks: () => void;
  onSettings: () => void;
  /** The start spot changed: the picture behind the menu goes there */
  onZone: (id: string) => void;
}

export interface MenuRecords {
  zones: Record<string, ZoneRecord>;
  today: { plan: DailyPlan; best: number; streak: number };
}

/** Title screen, over the live city */
export class MainMenu extends Screen {
  private readonly play: HTMLButtonElement;
  private readonly run: HTMLButtonElement;
  private readonly shift: HTMLButtonElement;
  private readonly shop: HTMLButtonElement;
  private readonly purse = el('small.purse');
  private readonly bar = el('i');
  private readonly chips: HTMLButtonElement[];
  private readonly record = el('p');
  private readonly daily: HTMLButtonElement;
  private readonly dailyRule = el('span');
  private readonly dailyBest = el('em');
  private records: MenuRecords | null = null;

  constructor(private readonly zones: ZoneChoice[], private zone: string, cb: MainMenuCallbacks) {
    super('menu', 'Main menu');
    this.play = button('Loading', cb.onPlay, 'main');
    this.play.dataset.first = '';
    this.run = button('Two-minute run', cb.onRun);
    this.shift = button('Coffee shift', cb.onShift);
    this.daily = el('button.daily-card', { type: 'button', onclick: cb.onDaily }, el('strong', null, 'Daily run'), this.dailyBest, this.dailyRule);
    this.shop = button('Shop', cb.onShop);
    this.shop.append(this.purse);
    this.chips = zones.map((z) => {
      const chip = el('button.chip', { type: 'button' }, z.name, el('i'));
      chip.dataset.zone = z.id;
      chip.setAttribute('aria-pressed', String(z.id === zone));
      chip.addEventListener('click', () => {
        this.setZone(z.id);
        cb.onZone(z.id);
      });
      return chip;
    });
    this.root.append(el('div.panel', null,
      el('h1', { translate: false }, el('span', null, 'Amman'), el('span', null, 'Skateboard'), el('span', null, 'Legend')),
      el('div.arabic', { lang: 'ar' }, 'أسطورة سكيت عمّان'),
      el('p.pitch', null, 'Skate Amman. Link tricks to score, carry coffee for money, take the spots.'),
      this.play,
      el('div.load', null, this.bar),
      this.run,
      this.shift,
      this.daily,
      button('Ride with a friend', cb.onFriend),
      button('Boards', cb.onBoards),
      button('Goals', cb.onGoals),
      button('Rider and board', cb.onCustomize),
      this.shop,
      button('Tricks and controls', cb.onTricks),
      button('Settings', cb.onSettings),
      el('div.spacer'),
      el('h3', null, 'Start in'),
      el('div.row', null, ...this.chips),
      this.record,
      el('button.chip.tongue', { type: 'button', onclick: () => speak(spoken() === 'ar' ? 'en' : 'ar') }, spoken() === 'ar' ? 'English' : 'العربية'),
    ));
    this.record.style.marginTop = '14px';
    this.setLoading(0, 1);
  }

  /** Marks the part of town the title screen stands in */
  setZone(id: string): void {
    this.zone = id;
    for (const c of this.chips) c.setAttribute('aria-pressed', String(c.dataset.zone === id));
    this.showRecord();
  }

  /** Only the name stands over the film; the rest comes in when it ends */
  set opening(on: boolean) { this.root.classList.toggle('opening', on); }

  /** What there is to spend */
  setMoney(text: string): void { this.purse.textContent = text; }

  setLoading(done: number, total: number): void {
    const ready = done >= total;
    const lostFocus = this.isVisible && !this.root.contains(document.activeElement);
    this.play.disabled = this.run.disabled = this.shift.disabled = this.daily.disabled = !ready;
    this.play.textContent = ready ? 'Skate' : 'Loading';
    this.bar.style.scale = `${done / Math.max(1, total)} 1`;
    this.root.classList.toggle('ready', ready);
    if (ready && lostFocus) this.play.focus({ preventScroll: true });
  }

  /** Bests and medals of each part of town, and the run of the day */
  setRecords(records: MenuRecords): void {
    this.records = records;
    const { plan, best, streak } = records.today;
    this.dailyRule.textContent = dailyText(this.zones.find((z) => z.id === plan.zone)?.name ?? '', plan);
    this.dailyBest.textContent = [best ? `Best ${num(best)}` : 'Not played today', streak > 0 ? `${streak} ${streak === 1 ? 'day' : 'days'} running` : ''].filter(Boolean).join(', ');
    for (const c of this.chips) {
      const medal = records.zones[c.dataset.zone!]?.medal, dot = c.querySelector('i')!;
      dot.className = medal ? `medal-dot ${medal}` : '';
      dot.title = medal ? MEDAL_NAMES[medal] : '';
    }
    this.showRecord();
  }

  private showRecord(): void {
    const r = this.records?.zones[this.zone];
    if (r) this.record.textContent = recordText(this.zones.find((z) => z.id === this.zone)?.name ?? '', r);
  }
}
