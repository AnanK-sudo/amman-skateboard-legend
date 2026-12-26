import type { CoffeeStop } from '@/world/coffeeStops';
import { route, type Place } from '@/world/streets';

/** Cups on a tray */
export const CUPS = 4;
/** How near a customer has to be passed, metres */
export const REACH = 3.2;
/** On the clock at the start of a shift, before the way there */
const HEAD_START = 18;
/** The clock holds no more than this, so a good rider cannot save up a quiet half hour. A long way there may take it over */
const MOST = 60;
/** Metres a second the clock allows for: easy at first, and at its hardest after so many deliveries */
const PACE = { from: 6.5, to: 15, over: 15 };
/** On top of that for every delivery, less and less, and for one that is still hot */
const BREATHER = 4, HOT_TIME = 2;
/** The coffee is hot for this much of the time the way should take, and cold by the second */
const HOT = 0.95, COLD = 1.7;
/** Seconds the way should take, by the metre */
const FAIR = 1 / 7.5;
/** Orders come from further and further away */
const NEAR = 55, SPREAD = 90, FURTHER = 22;

export interface Order { to: CoffeeStop; length: number; /** Seconds since it was handed over */ age: number; cups: number; /** Dinars, from tricks on the way */ tips: number; /** Seconds the way should take */ fair: number }
export interface Delivered { to: CoffeeStop; cups: number; hot: boolean; fare: number; tips: number; time: number }
export interface ShiftResult { earned: number; deliveries: number; hot: number; full: number; spilled: number; tips: number }

/** To the nearest five piastres, the smallest change anybody bothers with */
const dinars = (n: number) => Math.round(n * 20) / 20;
/** What a banked combo is worth in tips: a bare jump nothing, and a long line as much as its links would apart, and more */
export const tipFor = (score: number): number => (score < 300 ? 0 : dinars(Math.min(8, score / 2000)));
/** Seconds a good combo puts on the clock */
export const timeFor = (score: number): number => (score < 1500 ? 0 : Math.min(5, Math.round(1 + score / 3000)));
/** Seconds a fall costs with one cup left, which is never lost: somebody will drink it */
export const LAST_CUP = 3;

/** Dinars in one shift for each medal, in the order of MEDALS */
export const WAGES: readonly number[] = [8, 25, 60, 110];
export interface Spill { cups: number; /** The tip that went with it */ tips: number; /** Seconds lost instead of a cup */ late: number }

/** A shift of coffee deliveries: one clock, and every tray handed over puts time back on it. The town has all the coffee it wants, so it ends when the clock does */
export class CoffeeShift {
  private _order: Order | null = null;
  private left = 0;
  private recent: string[] = [];
  private result: ShiftResult = { earned: 0, deliveries: 0, hot: 0, full: 0, spilled: 0, tips: 0 };

  constructor(private readonly stops: CoffeeStop[], private readonly random: () => number = Math.random) {}

  get active(): boolean { return this._order !== null; }
  get order(): Readonly<Order> | null { return this._order; }
  get timeLeft(): number { return Math.max(0, this.left); }
  get over(): boolean { return this.active && this.left <= 0; }
  get current(): Readonly<ShiftResult> { return this.result; }
  /** 1 fresh, 0 cold */
  get heat(): number { const o = this._order; return o ? Math.max(0, Math.min(1, (COLD * o.fair - o.age) / ((COLD - HOT) * o.fair))) : 0; }

  start(at: Place): Order {
    this.result = { earned: 0, deliveries: 0, hot: 0, full: 0, spilled: 0, tips: 0 };
    this.recent = [];
    this.left = HEAD_START;
    return this.next(at);
  }

  cancel(): void { this._order = null; }

  /** warm: the coffee keeps its heat, as when a car does the work */
  tick(dt: number, warm = false): void {
    if (!this._order) return;
    this.left -= dt;
    if (!warm) this._order.age += dt;
  }

  /** A combo was banked with the tray in hand: the tip, and the seconds it bought */
  combo(score: number): { tip: number; time: number } {
    if (!this._order) return { tip: 0, time: 0 };
    const tip = tipFor(score), time = timeFor(score);
    this._order.tips = dinars(this._order.tips + tip);
    this.left += time;
    return { tip, time };
  }

  /** Fell: a cup goes, and what was tipped for it. Null when nothing is carried */
  spill(): Spill | null {
    const o = this._order;
    if (!o) return null;
    const { tips } = o, last = o.cups === 1;
    if (last) this.left -= LAST_CUP;
    else { o.cups--; this.result.spilled++; }
    o.tips = 0;
    return { cups: o.cups, tips, late: last ? LAST_CUP : 0 };
  }

  /** Close enough to hand it over? Then the money, and the next order */
  reach(at: Place): Delivered | null {
    const o = this._order;
    if (!o || Math.hypot(at.x - o.to.x, at.z - o.to.z) > REACH) return null;
    const hot = this.heat >= 1, fare = dinars((1 + o.length / 60) * (o.cups / CUPS) * (0.6 + 0.4 * this.heat)), r = this.result;
    r.earned = dinars(r.earned + fare + o.tips);
    r.tips = dinars(r.tips + o.tips);
    r.deliveries++;
    if (hot) r.hot++;
    if (o.cups === CUPS) r.full++;
    const was = this.left;
    if (hot) this.left += HOT_TIME;
    const { to, cups, tips } = o;
    this.next(at);
    return { to, cups, hot, fare, tips, time: this.left - was };
  }

  finish(): ShiftResult {
    this._order = null;
    return { ...this.result };
  }

  private next(at: Place): Order {
    const n = this.result.deliveries, most = NEAR + SPREAD + n * FURTHER;
    const ways = this.stops.filter((s) => !this.recent.includes(s.id)).map((to) => ({ to, length: route(at, to).length })).filter((w) => w.length > NEAR);
    const fit = ways.filter((w) => w.length < most), from = fit.length ? fit : [ways.reduce((a, b) => (b.length < a.length ? b : a))];
    const { to, length } = from[Math.floor(this.random() * from.length) % from.length];
    this.recent = [...this.recent, to.id].slice(-3);
    const hard = Math.min(1, n / PACE.over), way = length / (PACE.from + (PACE.to - PACE.from) * hard);
    this.left = Math.min(Math.max(MOST, way), this.left + BREATHER * (1 - hard) + way);
    this._order = { to, length, age: 0, cups: CUPS, tips: 0, fair: length * FAIR + 4 };
    return this._order;
  }
}
