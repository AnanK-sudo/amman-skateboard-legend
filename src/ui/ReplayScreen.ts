import { Screen } from './Screen';
import { button, el } from './dom';
import { REPLAY_VIEWS, REPLAY_VIEW_NAMES, type ReplayView } from '@/player/replay/ReplayCamera';
import type { Take } from '@/player/replay/ReplayTape';

const SPEEDS: [number, string][] = [[1, 'Normal'], [0.5, 'Half'], [0.25, 'Slow']];
/** Radians to a pixel dragged */
const DRAG = 0.006;

export interface ReplayControls {
  onPlay(): void;
  onSeek(time: number): void;
  onSpeed(speed: number): void;
  onView(view: ReplayView): void;
  onTurn(x: number, y: number): void;
  onZoom(by: number): void;
  onSave(): void;
  onBack(): void;
}

/** The bar under the replay. The picture over it is the game's own, and takes drags and pinches */
export class ReplayScreen extends Screen {
  private readonly title = el('b.replay-title');
  private readonly play: HTMLButtonElement;
  private readonly line = el('input', { type: 'range', min: '0', max: '1', step: '0.05', ariaLabel: 'Time' });
  private readonly speeds: HTMLButtonElement[];
  private readonly views: HTMLButtonElement[];
  private readonly save: HTMLButtonElement;
  private readonly bar: HTMLElement;
  private from = 0;
  private readonly fingers = new Map<number, { x: number; y: number }>();

  constructor(private readonly on: ReplayControls, canSave: boolean) {
    super('replay', 'Replay');
    this.setOnBack(on.onBack);
    this.backKeys = ['KeyP'];
    const chip = (label: string, onclick: () => void) => el('button.chip', { type: 'button', onclick }, label);
    this.play = chip('Play', on.onPlay);
    this.play.classList.add('replay-play');
    this.play.dataset.first = '';
    this.line.oninput = () => on.onSeek(this.from + Number(this.line.value));
    this.speeds = SPEEDS.map(([speed, name]) => chip(name, () => on.onSpeed(speed)));
    this.views = REPLAY_VIEWS.map((v) => chip(REPLAY_VIEW_NAMES[v], () => on.onView(v)));
    this.save = button('Save the video', on.onSave);
    this.save.hidden = !canSave;
    const picture = el('div.replay-picture');
    this.bar = el('div.replay-bar', null,
      el('div.replay-top', null, this.title, this.save, button('Back', on.onBack)),
      el('div.replay-line', null, this.play, this.line),
      el('div.replay-chips', null, el('div.row', null, ...this.views), el('div.row', null, ...this.speeds)),
    );
    this.root.append(picture, this.bar);
    this.listen(picture);
  }

  open(take: Take): void {
    this.from = take.from;
    this.line.max = String(take.to - take.from);
    const { kind, links, score } = take;
    this.title.textContent = kind === 'fall' ? 'Your last fall' : kind === 'ride' ? 'Your last ride' : links > 1 ? `${links} trick combo` : 'Your last trick';
    if (score > 0) this.title.append(' ', el('small', null, score.toLocaleString('en')));
    this.forgetFocus();
    this.show();
  }

  /** Pixels at the bottom of the window that the picture is not seen through */
  get covered(): number { return this.bar.offsetHeight; }

  /** While a video is made everything but the way out is put away */
  set saving(on: boolean) { this.root.classList.toggle('saving', on); }

  update(time: number, playing: boolean, speed: number, view: ReplayView): void {
    this.line.value = String(time - this.from);
    const label = playing ? 'Pause' : 'Play';
    if (this.play.getAttribute('data-now') !== label) {
      this.play.textContent = label;
      this.play.setAttribute('data-now', label);
    }
    SPEEDS.forEach(([s], i) => this.press(this.speeds[i], s === speed));
    REPLAY_VIEWS.forEach((v, i) => this.press(this.views[i], v === view));
  }

  private press(chip: HTMLElement, on: boolean): void {
    if (chip.getAttribute('aria-pressed') !== String(on)) chip.setAttribute('aria-pressed', String(on));
  }

  private listen(picture: HTMLElement): void {
    const { fingers } = this;
    const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    picture.addEventListener('pointerdown', (e) => {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      picture.setPointerCapture?.(e.pointerId);
    });
    picture.addEventListener('pointermove', (e) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const before = fingers.size === 2 ? gap() : 0;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 1) this.on.onTurn(-(e.clientX - was.x) * DRAG, (e.clientY - was.y) * DRAG);
      else if (fingers.size === 2) this.on.onZoom(before / Math.max(1, gap()));
    });
    for (const kind of ['pointerup', 'pointercancel'] as const) picture.addEventListener(kind, (e) => fingers.delete(e.pointerId));
    picture.addEventListener('wheel', (e) => { e.preventDefault(); this.on.onZoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  }
}
