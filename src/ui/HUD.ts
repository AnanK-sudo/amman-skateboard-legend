import { el, keyNames, sayKeys, withKeys } from './dom';
import type { MapView } from './Minimap';
import { WORD } from '@/player/SignatureWord';

/** What the HUD shows of the style rank */
export interface StyleView { rank: number; name: string; fill: number; bonus: number }

export interface GoalView { id: string; text: string; progress: number; target: number }

type TagTone = 'plain' | 'gold' | 'green';

/** Space on screen for this many lines under the trick name */
const MAX_TAGS = 3;
/** On a phone one line at a time, each this many seconds at most, and no more than this many waiting */
const PHONE_TAG = 1.5, PHONE_WAITING = 4;
/** Milliseconds a goal stays up on a phone after something happened to it */
const PHONE_GOAL = 3500;

/** Everything drawn over the game while riding. Each kind of message has its own place, so none covers another */
export class HUD {
  private readonly root: HTMLElement;
  private readonly score = el('div.hud-score', null, '0');
  private readonly money = el('div.hud-money');
  private readonly rival = el('div.hud-rival');
  private readonly specialLabel = el('div.hud-special-label', null, 'Special');
  private readonly specialFill = el('div.hud-special-fill');
  private readonly word = el('div.hud-word', null, ...[...WORD].map((letter) => el('span', null, letter)));
  private readonly special = el('div.hud-special', null, this.word, this.specialLabel, el('div.hud-special-bar', null, this.specialFill));
  private readonly rankName = el('b');
  private readonly rankBonus = el('small');
  private readonly rank = el('div.hud-rank', null, el('div.hud-rank-ring', null, this.rankName), this.rankBonus);
  private readonly found = el('div.hud-found');
  private readonly zone = el('div.hud-zone');
  private readonly goals = el('div.hud-goals.hud-card');
  private readonly clock = el('div.hud-clock.hud-card');
  private readonly sayBox = el('div');
  private readonly tagBox = el('div.hud-tags');
  private readonly comboChain = el('div.hud-combo-chain');
  private readonly comboScore = el('div.hud-combo-score');
  private readonly comboTime = el('i');
  private readonly combo = el('div.hud-combo', null, this.comboChain, this.comboScore, el('div.hud-combo-time', null, this.comboTime));
  private readonly needle = el('i');
  private readonly balanceKeys = [el('kbd'), el('kbd')];
  private readonly balance = el('div.hud-balance', null, this.needle);
  private readonly balanceRow = el('div.row', null, this.balanceKeys[0], this.balance, this.balanceKeys[1]);
  private readonly prompt = el('div.hud-prompt');
  private readonly pick = el('div.hud-pick');
  private readonly speed = el('div.hud-speed');
  /** Last values written, so an unchanged frame never touches the page */
  private readonly last = new Map<string, string>();
  private sayTimer = 0;
  private goalTimer = 0;
  private readonly waiting: [string, TagTone, number][] = [];

  /** Lines go to the left column: in the middle they covered the rider. phone: the middle is kept free. Lines and goals come one at a time, the combo is one line at the bottom */
  constructor(map: MapView | null = null, private readonly phone = false) {
    const hud = document.getElementById('hud');
    if (!hud) throw new Error('HUD container #hud not found in DOM');
    this.root = hud;
    this.balance.style.margin = '0';
    this.balanceRow.style.alignItems = 'center';
    hud.append(
      el('div.hud-tl', null, this.score, this.money, this.rival, this.special, this.rank, phone ? this.goals : null, this.tagBox),
      el('div.hud-tr', null, this.zone, map?.canvas ?? null, this.found, phone ? null : this.goals),
      el('div.hud-top', null, this.clock),
      el('div.hud-mid', null, this.sayBox),
      el('div.hud-low', null, this.pick, this.prompt, this.balanceRow, this.combo),
      el('div.hud-bl', null, this.speed),
    );
    for (const e of [this.rival, this.goals, this.clock, this.combo, this.balanceRow, this.prompt, this.pick, this.found, this.rank, this.word]) e.hidden = true;
    this.setSpeed(0);
  }

  /** Runs write only when the value differs from the last one under this name */
  private changed(name: string, value: string): boolean {
    if (this.last.get(name) === value) return false;
    this.last.set(name, value);
    return true;
  }

  private toggle(node: HTMLElement, on: boolean): void {
    node.hidden = !on;
  }

  setVisible(on: boolean): void { this.root.classList.toggle('off', !on); }

  updateScore(score: number): void {
    if (!this.changed('score', String(score))) return;
    this.score.textContent = score.toLocaleString('en');
    this.score.classList.remove('bump');
    void this.score.offsetWidth;
    if (score > 0) this.score.classList.add('bump');
  }

  /** What is in the purse. up: just earned, so it is worth a look */
  setMoney(text: string, up = false): void {
    if (!this.changed('money', text)) return;
    this.money.textContent = text;
    this.money.classList.remove('bump');
    if (!up) return;
    void this.money.offsetWidth;
    this.money.classList.add('bump');
  }

  /** During a run: how far the next score on the board is; null hides it */
  setRival(text: string | null): void {
    if (!this.changed('rival', text ?? '')) return;
    this.toggle(this.rival, text !== null);
    this.rival.textContent = text;
  }

  setPickups(found: number, total: number): void {
    this.toggle(this.found, total > 0);
    this.found.textContent = `Found ${found} of ${total}`;
  }

  updateZone(name: string): void { this.zone.textContent = name; }

  /** Goals still open in this zone, closest to done first */
  setGoals(goals: GoalView[]): void {
    const shown = goals.slice(0, 3);
    if (!this.changed('goals', JSON.stringify(shown))) return;
    const before = new Map([...this.goals.children].map((c) => [(c as HTMLElement).dataset.id, (c as HTMLElement).dataset.progress]));
    this.toggle(this.goals, shown.length > 0);
    this.goals.replaceChildren(...shown.map((g) => {
      const bar = el('i');
      bar.style.setProperty('--p', String(Math.min(1, g.progress / g.target)));
      const count = g.target === 1 ? null : `${Math.floor(g.progress).toLocaleString('en')} / ${g.target.toLocaleString('en')}`;
      const row = el('div.hud-goal', null, sayKeys(g.text), el('b', null, count), bar);
      row.dataset.id = g.id;
      row.dataset.progress = String(g.progress);
      const was = before.get(g.id);
      if (was !== undefined && was !== row.dataset.progress) row.classList.add('moved');
      return row;
    }));
    if (this.phone) {
      this.goals.classList.add('show');
      clearTimeout(this.goalTimer);
      this.goalTimer = window.setTimeout(() => this.goals.classList.remove('show'), PHONE_GOAL);
      return;
    }
    // Back to full strength; the stylesheet lets it fade again
    for (const a of this.goals.getAnimations?.() ?? []) { a.currentTime = 0; a.play(); }
  }

  /** Seconds left in a timed run; null hides the clock */
  setClock(seconds: number | null): void {
    const text = seconds === null ? '' : seconds <= 0 ? 'Finish it!' : `${Math.floor(Math.ceil(seconds) / 60)}:${String(Math.ceil(seconds) % 60).padStart(2, '0')}`;
    if (!this.changed('clock', text)) return;
    this.toggle(this.clock, seconds !== null);
    this.clock.textContent = text;
    this.clock.classList.toggle('low', seconds !== null && seconds <= 10);
  }

  /** bonus: what the style rank multiplies the combo by when it is banked */
  updateCombo(chain: string[], multiplier: number, base: number, timeLeft: number | null, bonus = 1): void {
    const open = chain.length > 0;
    if (this.changed('comboOpen', String(open))) this.toggle(this.combo, open);
    if (!open) return;
    if (this.changed('combo', `${chain.length}|${multiplier}|${base}|${bonus}`)) {
      const visible = chain.slice(-5);
      this.comboChain.textContent = (chain.length > 5 ? '... + ' : '') + visible.join(' + ');
      this.comboScore.replaceChildren(base.toLocaleString('en'), multiplier > 1 ? el('em', null, `  x ${multiplier}`) : '', bonus > 1 ? el('i', null, `  x ${bonus}`) : '');
    }
    this.comboTime.style.scale = `${timeLeft ?? 1} 1`;
    this.comboTime.classList.toggle('late', timeLeft !== null && timeLeft < 0.35);
  }

  /** The trick just landed, big in the middle; a newer one replaces it */
  say(text: string, opts: { points?: number; stale?: boolean; big?: boolean; tone?: 'special' | 'bail' } = {}): void {
    const node = el('div.hud-say', null, text, opts.points ? el('small', null, `+${opts.points.toLocaleString('en')}`, opts.stale ? el('i', null, ' stale') : null) : null);
    if (opts.big) node.classList.add('big');
    if (opts.tone) node.classList.add(opts.tone);
    this.sayBox.replaceChildren(node);
    clearTimeout(this.sayTimer);
    this.sayTimer = window.setTimeout(() => {
      node.classList.add('gone');
      this.sayTimer = window.setTimeout(() => node.remove(), 350);
    }, (opts.big ? 1700 : 1000) * (this.phone ? 0.65 : 1));
  }

  /** A line under it: stance, records, goals, unlocks. These stack */
  tag(text: string, tone: TagTone = 'plain', seconds = 1.8): void {
    if (this.phone) {
      if (this.waiting.length < PHONE_WAITING) this.waiting.push([text, tone, Math.min(seconds, PHONE_TAG)]);
      if (!this.tagBox.firstElementChild) this.nextTag();
      return;
    }
    this.showTag(text, tone, seconds);
  }

  private nextTag(): void {
    const next = this.waiting.shift();
    if (next) this.showTag(...next);
  }

  private showTag(text: string, tone: TagTone, seconds: number): void {
    const node = el('div', null, el('div.hud-tag', null, text));
    if (tone !== 'plain') node.firstElementChild!.classList.add(tone);
    while (this.tagBox.children.length >= MAX_TAGS) this.tagBox.firstElementChild!.remove();
    this.tagBox.append(node);
    setTimeout(() => node.firstElementChild!.classList.add('gone'), seconds * 1000);
    setTimeout(() => { node.remove(); if (this.phone) this.nextTag(); }, seconds * 1000 + (this.phone ? 150 : 400));
  }

  /** Line near the bottom, with [K] for a key; null hides it. offer: it can be tapped */
  /** The keys are called something else now. Key caps see to themselves */
  renamed(): void { for (const part of ['special', 'balance']) this.last.delete(part); }

  setPrompt(text: string | null, offer = false): void {
    if (!this.changed('prompt', text === null ? '' : text + offer)) return;
    this.prompt.classList.toggle('offer', offer);
    this.toggle(this.prompt, text !== null);
    this.prompt.replaceChildren(...withKeys(text ?? ''));
  }

  /** The flip that letting go would throw, while it is being picked */
  setPick(name: string | null): void {
    if (!this.changed('pick', name ?? '')) return;
    this.toggle(this.pick, name !== null);
    this.pick.textContent = name ?? '';
  }

  /** Balance needle, -1 to 1, with the key that moves it each way; null hides the bar */
  setBalance(value: number | null, keys: readonly [string, string] = ['S', 'W']): void {
    if (this.changed('balance', value === null ? '' : keys.join())) {
      this.toggle(this.balanceRow, value !== null);
      this.balanceKeys.forEach((k, i) => { k.textContent = keyNames.get(keys[i]) ?? keys[i]; });
    }
    if (value !== null) this.needle.style.translate = `${Math.max(-1, Math.min(1, value)) * (this.phone ? 75 : 130)}px`;
  }

  /** Special meter, 0 to 1; ready: a signature move is waiting on K */
  setSpecial(value: number, ready: boolean): void {
    if (!this.changed('special', `${value.toFixed(2)}${ready}`)) return;
    this.special.classList.toggle('ready', ready);
    this.specialLabel.textContent = ready ? `Special: ${this.phone ? '' : 'press '}${keyNames.get('K') ?? 'K'}` : 'Special';
    this.specialFill.style.scale = `${value.toFixed(2)} 1`;
  }

  /** Letter, ring and what it pays; hidden until there is something in it */
  setStyle(s: StyleView): void {
    const fill = s.fill.toFixed(2), was = Number(this.last.get('rank') ?? 0);
    if (this.changed('rankFill', fill)) this.rank.style.setProperty('--p', fill);
    if (this.changed('rankShown', String(s.rank > 0 || s.fill > 0))) this.toggle(this.rank, s.rank > 0 || s.fill > 0);
    if (!this.changed('rank', String(s.rank))) return;
    this.rank.dataset.rank = String(s.rank);
    this.rankName.textContent = s.name;
    this.rankBonus.textContent = s.bonus > 1 ? `x ${s.bonus}` : '';
    this.rank.classList.remove('up');
    void this.rank.offsetWidth;
    if (s.rank > was) this.rank.classList.add('up');
  }

  /** Letters of the signature word lit so far; whole while it holds the special ready */
  setWord(lit: number, whole: boolean): void {
    if (!this.changed('word', `${lit}${whole}`)) return;
    this.toggle(this.word, lit > 0);
    this.word.classList.toggle('whole', whole);
    [...this.word.children].forEach((letter, i) => letter.classList.toggle('lit', i < lit));
  }

  /** Metres a second */
  setSpeed(speed: number, cruising = false): void {
    const kmh = String(Math.round(speed * 3.6));
    if (this.changed('speed', kmh + cruising)) this.speed.replaceChildren(kmh, el('small', null, cruising ? 'km/h, cruising' : 'km/h'));
  }
}
