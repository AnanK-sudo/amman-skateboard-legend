import { Screen } from './Screen';
import { button, el } from './dom';

export interface ZoneChoice { id: string; name: string }

export interface MainMenuCallbacks {
  onPlay: () => void;
  onRun: () => void;
  onGoals: () => void;
  onCustomize: () => void;
  onTricks: () => void;
  onSettings: () => void;
  /** The start spot changed: the picture behind the menu goes there */
  onZone: (id: string) => void;
}

/** Title screen, over the live city */
export class MainMenu extends Screen {
  private readonly play: HTMLButtonElement;
  private readonly run: HTMLButtonElement;
  private readonly bar = el('i');
  private readonly chips: HTMLButtonElement[];
  private readonly record = el('p');

  constructor(zones: ZoneChoice[], zone: string, cb: MainMenuCallbacks) {
    super('menu', 'Main menu');
    this.play = button('Loading', cb.onPlay, 'main');
    this.play.dataset.first = '';
    this.run = button('Two-minute run', cb.onRun);
    this.chips = zones.map((z) => {
      const chip = el('button.chip', { type: 'button' }, z.name);
      chip.dataset.zone = z.id;
      chip.setAttribute('aria-pressed', String(z.id === zone));
      chip.addEventListener('click', () => {
        this.setZone(z.id);
        cb.onZone(z.id);
      });
      return chip;
    });
    this.root.append(el('div.panel', null,
      el('h1', null, el('span', null, 'Amman'), el('span', null, 'Skateboard'), el('span', null, 'Legend')),
      el('div.arabic', { lang: 'ar' }, 'أسطورة سكيت عمّان'),
      this.play,
      el('div.load', null, this.bar),
      this.run,
      button('Goals', cb.onGoals),
      button('Rider and board', cb.onCustomize),
      button('Tricks and controls', cb.onTricks),
      button('Settings', cb.onSettings),
      el('div.spacer'),
      el('h3', null, 'Start in'),
      el('div.row', null, ...this.chips),
      this.record,
    ));
    this.record.style.marginTop = '14px';
    this.setLoading(0, 1);
  }

  /** Marks the part of town the title screen stands in */
  setZone(id: string): void {
    for (const c of this.chips) c.setAttribute('aria-pressed', String(c.dataset.zone === id));
  }

  setLoading(done: number, total: number): void {
    const ready = done >= total;
    const lostFocus = this.isVisible && !this.root.contains(document.activeElement);
    this.play.disabled = this.run.disabled = !ready;
    this.play.textContent = ready ? 'Skate' : 'Loading';
    this.bar.style.scale = `${done / Math.max(1, total)} 1`;
    this.root.classList.toggle('ready', ready);
    if (ready && lostFocus) this.play.focus({ preventScroll: true });
  }

  setRecord(text: string): void { this.record.textContent = text; }
}
