import { toLocal, type VehicleState } from '@/world/traffic/Traffic';

export interface Passer { x: number; z: number; feetY: number; yaw: number; speed: number }
export type PassKind = 'side' | 'front' | 'thread';
export interface Pass { kind: PassKind; points: number }

/** Half the width of a rider */
const RIDER = 0.32;
/** Nearer than this is touching */
const TOUCH = 0.04;
/** Room left between rider and bodywork for a pass to pay */
const CLOSE = 1.3;
/** A pass is over, and the same vehicle can pay again, once it is this far off */
const REARM = 5;
/** Slowest vehicle, slowest rider, and the least they must differ by: rolling along with a bus is not a pass */
const MOVING = 2;
const RIDER_MIN = 5;
const PASSING_MIN = 3;
/** Metres the two must have moved past each other while close */
const TRAVEL_MIN = 2;
/** The front of a vehicle counts as far as it gets in this many seconds, and no further than FRONT_MOST */
const FRONT_TIME = 0.8;
const FRONT_MOST = 6;
/** Between two vehicles: the free room there may be in all, and how far through the rider must get */
const THREAD_ROOM = 6;
const THREAD_THROUGH = 1.5;
/** One on either side: how far apart the ways to them have to point */
const OPPOSITE = -0.6;
/** A knock or a fall this soon after takes the points away */
const SETTLE = 0.45;
/** Least points and what closeness adds, before speed */
const PAY: Record<PassKind, { base: number; close: number }> = { side: { base: 100, close: 250 }, front: { base: 290, close: 250 }, thread: { base: 390, close: 250 } };
/** Speed past each other: at PASSING_MIN and at FAST_PASS */
const SLOW_SHARE = 0.7;
const FAST_SHARE = 1.4;
const FAST_PASS = 18;
const RANK: Record<PassKind, number> = { side: 0, front: 1, thread: 2 };

interface Seen {
  /** Paid, or spoiled by a touch, until it is far away */
  spent: boolean;
  /** Nearest so far, and the speed past it then */
  best: number;
  bestPassing: number;
  travel: number;
  across: number;
}
interface Pending extends Pass { cars: VehicleState[]; left: number }

/** Free room between the rider and a vehicle, and the way to the nearest point of it */
function reach(v: VehicleState, p: { x: number; z: number }): { room: number; x: number; z: number; across: number; along: number } {
  const { across, along } = toLocal(v, p);
  const dAcross = Math.max(-v.half, Math.min(v.half, across)) - across, dAlong = Math.max(v.back, Math.min(v.front, along)) - along;
  const d = Math.hypot(dAcross, dAlong), sin = Math.sin(v.yaw), cos = Math.cos(v.yaw);
  return { room: d - RIDER, x: (dAcross * cos + dAlong * sin) / (d || 1), z: (-dAcross * sin + dAlong * cos) / (d || 1), across, along };
}

/** Watches the rider go past moving vehicles without touching them. One payment a vehicle a pass, the best thing that was done */
export class NearMiss {
  private readonly seen = new Map<VehicleState, Seen>();
  private pending: Pending[] = [];
  /** The two vehicles the rider is between, and where between them they came in */
  private between: { a: VehicleState; b: VehicleState; across: number; along: number; tightest: number; passing: number } | null = null;

  /** Passes that have held up. passer null: nobody is riding past anything */
  update(dt: number, passer: Passer | null, vehicles: readonly VehicleState[]): Pass[] {
    if (!passer) { this.between = null; for (const s of this.seen.values()) this.restart(s); return this.settle(dt); }
    const near: { v: VehicleState; room: number; x: number; z: number; across: number; along: number; passing: number }[] = [];
    for (const v of vehicles) {
      const s = this.of(v), at = reach(v, passer);
      const passing = Math.hypot(Math.sin(passer.yaw) * passer.speed - Math.sin(v.yaw) * v.speed, Math.cos(passer.yaw) * passer.speed - Math.cos(v.yaw) * v.speed);
      const crossed = s.across * at.across < 0;
      s.across = at.across;
      // Over it, or on its roof
      if (passer.feetY > v.top - 0.1) { this.restart(s); continue; }
      if (at.room < TOUCH) { this.touched(v); continue; }
      if (at.room > REARM) s.spent = false;
      if (at.room < THREAD_ROOM) near.push({ v, ...at, passing });
      const counts = passer.speed >= RIDER_MIN && v.speed >= MOVING && passing >= PASSING_MIN;
      const ahead = at.along - v.front, ends = Math.min(FRONT_MOST, v.speed * FRONT_TIME + RIDER);
      if (counts && crossed && ahead > 0 && ahead < ends) this.queue('front', [v], 1 - (ahead - RIDER) / ends, passing);
      if (at.room < CLOSE) {
        s.travel += passing * dt;
        if (counts && at.room < s.best) { s.best = at.room; s.bestPassing = passing; }
      } else {
        if (s.best < CLOSE && s.travel >= TRAVEL_MIN) this.queue('side', [v], 1 - s.best / CLOSE, s.bestPassing);
        this.restart(s);
      }
    }
    this.thread(passer, near);
    return this.settle(dt);
  }

  /** Bodywork was touched: nothing that was about to pay does. v: what was touched, or whatever is near */
  touched(v?: VehicleState): void {
    this.pending = [];
    this.between = null;
    for (const [car, s] of this.seen) if (v ? car === v : s.best < Infinity) { this.restart(s); s.spent = true; }
  }

  /** Fell, or was moved */
  forget(): void { this.pending = []; this.between = null; this.seen.clear(); }

  /** Rider and vehicle know each other already: no pay until it has been far away */
  spend(v: VehicleState): void { this.of(v).spent = true; }

  private thread(passer: Passer, near: { v: VehicleState; room: number; x: number; z: number; passing: number }[]): void {
    const b = this.between;
    if (b) {
      const one = near.find((n) => n.v === b.a), two = near.find((n) => n.v === b.b);
      if (one && two && one.x * two.x + one.z * two.z < OPPOSITE) {
        b.tightest = Math.min(b.tightest, one.room + two.room);
        b.passing = Math.max(b.passing, one.passing, two.passing);
        return;
      }
      this.between = null;
      const at = toLocal(b.a, passer);
      if (Math.hypot(at.across - b.across, at.along - b.along) >= THREAD_THROUGH) this.queue('thread', [b.a, b.b], 1 - b.tightest / THREAD_ROOM, b.passing);
    }
    if (passer.speed < RIDER_MIN) return;
    for (const one of near) for (const two of near) {
      if (one === two || one.room + two.room > THREAD_ROOM || Math.max(one.v.speed, two.v.speed) < MOVING) continue;
      if (one.x * two.x + one.z * two.z >= OPPOSITE) continue;
      const { across, along } = toLocal(one.v, passer);
      this.between = { a: one.v, b: two.v, across, along, tightest: one.room + two.room, passing: Math.max(one.passing, two.passing) };
      return;
    }
  }

  private queue(kind: PassKind, cars: VehicleState[], close: number, passing: number): void {
    const same = this.pending.filter((p) => p.cars.some((c) => cars.includes(c)));
    // Already paid for, unless this is a better way of putting what is about to pay
    if (same.some((p) => RANK[p.kind] >= RANK[kind]) || (same.length === 0 && cars.some((c) => this.of(c).spent))) return;
    const fast = Math.max(0, Math.min(1, (passing - PASSING_MIN) / (FAST_PASS - PASSING_MIN)));
    const points = (PAY[kind].base + PAY[kind].close * Math.max(0, Math.min(1, close))) * (SLOW_SHARE + (FAST_SHARE - SLOW_SHARE) * fast);
    this.pending = this.pending.filter((p) => !same.includes(p));
    this.pending.push({ kind, cars, points: Math.round(points / 10) * 10, left: SETTLE });
    for (const c of cars) this.of(c).spent = true;
  }

  private settle(dt: number): Pass[] {
    for (const p of this.pending) p.left -= dt;
    const done = this.pending.filter((p) => p.left <= 0);
    this.pending = this.pending.filter((p) => p.left > 0);
    return done.map(({ kind, points }) => ({ kind, points }));
  }

  private of(v: VehicleState): Seen {
    let s = this.seen.get(v);
    if (!s) this.seen.set(v, s = { spent: false, best: Infinity, bestPassing: 0, travel: 0, across: 0 });
    return s;
  }

  private restart(s: Seen): void { s.best = Infinity; s.bestPassing = 0; s.travel = 0; }
}
