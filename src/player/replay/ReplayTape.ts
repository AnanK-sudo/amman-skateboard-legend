import type { SkaterAnimState } from '../SkaterModel';
import { FALLS, type FallId } from '../bail/falls';
import { C, FLAG, WIDTH, between, fallIn, readRow, writeRow } from '../ghost/channels';

/** Samples a second of game time: fast enough for a board that turns over in a third of a second */
const RATE = 30;
/** Seconds kept. What came before is written over */
const LENGTH = 30;
const SIZE = RATE * LENGTH;
/** Seconds shown before the rider left the ground and after the tricks ended */
const LEAD = 1.2;
const TAIL = 1.4;
/** A fall goes on after the tricks are lost */
const FALL_TAIL = 2.6;
/** With no trick on the tape the last of the ride is shown, this many seconds */
const PLAIN = 8;
const NOWHERE = { x: 0, y: 0, z: 0 };
/** x, z and heading of a car */
const CAR = 3;

/** Something on wheels besides the rider, as it stands in the picture */
export interface Prop { position: { x: number; z: number }; rotation: { y: number } }
export interface Take { from: number; to: number; /** 'ride' when there was no trick to show */ kind: 'combo' | 'fall' | 'ride'; links: number; score: number }

/** Writes down the last half minute of riding, over and over, and finds the last trick in it. Times are seconds of game time */
export class ReplayTape {
  /** Seconds written so far, and the sample due next */
  private clock = 0;
  private count = 0;
  private readonly rows = Array.from({ length: SIZE }, () => new Float64Array(WIDTH));
  private cars: Float64Array[] = [];
  private readonly words: string[] = [''];
  private readonly numbers = new Map<string, number>([['', 0]]);
  private readonly row = new Float64Array(WIDTH);
  private jumped = false;
  /** When the rider last rolled along with nothing going on */
  private plainAt = 0;
  private openSince: number | null = null;
  private last: Take | null = null;

  /** Once a frame. `plain`: on the ground, no trick under way */
  record(dt: number, look: SkaterAnimState, cars: readonly Prop[], plain: boolean, comboOpen: boolean): void {
    this.clock += dt;
    if (comboOpen) this.openSince ??= this.plainAt;
    else {
      this.openSince = null;
      if (plain) this.plainAt = this.clock;
    }
    if (this.count > 0 && this.clock * RATE < this.count) return;
    // A slow frame fills in what it missed, so that time on the tape runs evenly
    const n = Math.min(SIZE, Math.floor(this.clock * RATE) + 1 - this.count);
    this.count = Math.floor(this.clock * RATE) + 1 - n;
    if (this.cars.length === 0) this.cars = Array.from({ length: SIZE }, () => new Float64Array(cars.length * CAR));
    const before = this.count > 0 ? this.rows[(this.count - 1) % SIZE].slice() : null;
    writeRow(this.row, look, 0, NOWHERE, this.number);
    if (this.jumped) this.row[C.flags] |= FLAG.cut;
    for (let i = 1; i <= n; i++) {
      const at = this.count % SIZE;
      if (before && n > 1) between(before, this.row, i / n, this.rows[at]);
      if (!before || i === n) this.rows[at].set(this.row);
      cars.forEach((c, k) => this.cars[at].set([c.position.x, c.position.z, c.rotation.y], k * CAR));
      this.count++;
    }
    this.jumped = false;
  }

  /** The rider was put somewhere else: nothing leads up to the next sample */
  cut(): void {
    this.jumped = true;
    this.openSince = null;
    this.plainAt = this.clock;
  }

  /** The tricks are over: points taken, or lost in a fall */
  ended(kind: 'combo' | 'fall', links = 0, score = 0): void {
    this.last = { from: (this.openSince ?? this.plainAt) - LEAD, to: this.clock + (kind === 'fall' ? FALL_TAIL : TAIL), kind, links, score };
    this.openSince = null;
  }

  get now(): number { return Math.max(0, (this.count - 1) / RATE); }
  private get first(): number { return Math.max(0, this.count - SIZE) / RATE; }

  /** The last trick, combo or fall with a little before and after, or the last of the ride. Null with next to nothing on the tape */
  take(): Take | null {
    const { now, first } = this;
    // One still going on is the newest there is
    const t: Take = this.openSince !== null ? { from: this.openSince - LEAD, to: now, kind: 'combo', links: 0, score: 0 }
      : this.last && this.last.to - TAIL > first + 1 ? { ...this.last } : { from: now - PLAIN, to: now, kind: 'ride', links: 0, score: 0 };
    t.to = Math.min(t.to, now);
    t.from = Math.max(t.from, first);
    // Neither side of a jump across town belongs to the other. The one that holds most of it stays
    for (let i = Math.ceil(t.from * RATE) + 1; i <= t.to * RATE; i++) {
      if (!(this.rows[i % SIZE][C.flags] & FLAG.cut)) continue;
      if (i / RATE - t.from > t.to - i / RATE) { t.to = (i - 1) / RATE; break; }
      t.from = i / RATE;
    }
    return t.to - t.from < 0.5 ? null : t;
  }

  /** Fills in the rider at a time on the tape */
  read(time: number, out: SkaterAnimState): void {
    const [a, b, f] = this.around(time);
    between(this.rows[a], this.rows[b], f, this.row);
    readRow(this.row, this.words, NOWHERE, out);
    const fall = fallIn(this.row, this.words);
    out.bail = fall && { ...fall, fall: fall.fall in FALLS ? fall.fall as FallId : 'stumble' };
  }

  /** Puts the cars where they were */
  readCars(time: number, cars: readonly Prop[]): void {
    if (this.cars.length === 0) return;
    const [i, j, f] = this.around(time), a = this.cars[i], b = this.cars[j];
    cars.forEach((c, n) => {
      const k = n * CAR, turn = b[k + 2] - a[k + 2];
      c.position.x = a[k] + (b[k] - a[k]) * f;
      c.position.z = a[k + 1] + (b[k + 1] - a[k + 1]) * f;
      c.rotation.y = a[k + 2] + Math.atan2(Math.sin(turn), Math.cos(turn)) * f;
    });
  }

  /** When the fall going on at this time began, or null */
  fallStart(time: number): number | null {
    let i = Math.floor(time * RATE);
    if (fallIn(this.rows[i % SIZE], this.words) === null) return null;
    while (i / RATE > this.first && fallIn(this.rows[i % SIZE], this.words) !== null) i--;
    return i / RATE;
  }

  private around(time: number): [number, number, number] {
    const at = Math.max(this.first, Math.min(time, this.now)) * RATE, i = Math.floor(at + 1e-6);
    return [i % SIZE, Math.min(i + 1, this.count - 1) % SIZE, Math.max(0, at - i)];
  }

  private readonly number = (text: string): number => {
    let n = this.numbers.get(text);
    if (n === undefined) { n = this.words.push(text) - 1; this.numbers.set(text, n); }
    return n;
  };
}
