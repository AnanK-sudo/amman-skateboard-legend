import type * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { Box } from 'cannon-es';
import type { Signal } from './Signals';
import type { StreetPath } from './StreetPath';
import type { Wheel } from '../objects/wheels';

export interface Vehicle {
  mesh: THREE.Object3D;
  /** Upright boxes in the vehicle's own space, built standing at the origin and facing +Z */
  bodies: CANNON.Body[];
  /** Back and front, along its length */
  axles: [number, number];
  /** Pitch of its engine: 1 for a pickup, less for something bigger */
  engine: number;
  /** A headlight and a back lamp, in its own space. The other side mirrors them */
  lamps: Record<'head' | 'tail', [x: number, y: number, z: number]>;
  /** What dips and leans on the springs. Left out: all of it */
  sprung?: THREE.Object3D;
  wheels?: Wheel[];
}

/** How somebody drives */
export interface Manner {
  /** Pulling away and slowing down when nothing is wrong, m/s² */
  pull: number;
  brake: number;
  /** Seconds kept to the one in front, and seconds before noticing that it has moved off */
  headway: number;
  react: number;
  /** m/s round the corner of a block */
  corner: number;
  /** Goes round whoever has pulled up at the kerb */
  passes: boolean;
  /** m/s with the foot to the floor, for a rider on the bumper */
  flat: number;
}

export interface Driver {
  vehicle: Vehicle;
  /** Where on the loop it starts */
  start: number;
  /** m/s on the straights */
  cruise: number;
  /** Places on the loop where it pulls up, and for how many seconds */
  stops: number[];
  dwell: number;
  /** Pitch of its horn, Hz */
  horn: number;
  manner: Manner;
  /** A taxi: its next stop is wherever somebody waves */
  hails?: boolean;
}

export interface Point { x: number; y: number; z: number }
/** why: somebody in the road, or somebody at the kerb or asleep at a green light with a queue behind them */
export interface Honk { x: number; z: number; pitch: number; why: 'road' | 'kerb' }
/** A vehicle ran into someone: how fast it was going, and whether its nose did it */
export interface Knock { speed: number; nose: boolean }

/** A vehicle as it stands now. Its box runs from back to front along its yaw, half to either side */
export interface VehicleState { vehicle: Vehicle; s: number; speed: number; x: number; z: number; yaw: number; half: number; back: number; front: number; top: number }

/** For somebody in the road */
const BRAKE_HARD = 7;
/** All the brakes have */
const BRAKE_MOST = 9;
/** What the brakes are kept in hand for: the bumper in front, a stop, a corner */
const BRAKE_FIRM = 4.5;
/** How fast a foot goes down on the brake and on the accelerator, m/s³ */
const JERK_DOWN = 9;
const JERK_UP = 3;
/** Left between bumpers, and between a bumper and somebody in the road */
const GAP = 2.2;
/** Never nearer than this to the one in front, however late the braking */
const GAP_LEAST = 1;
const CLEAR = 1.6;
/** Somebody this far outside the width of a vehicle is not in its way */
const SIDE_CLEAR = 0.7;
/** Somebody holding on behind makes a vehicle this much longer for the next one, and is this close to the bumper */
const TOWED_TAIL = 1.4;
const TOWED_REACH = 3;
const LOOK_STEP = 0.6;
const LONGEST_STEP = 0.1;
const PATIENCE = 1.2;
const HONK_EVERY = 3.5;
const HONKS = 3;
/** With a rider on the bumper: how much harder it pulls, brakes and corners, and how much closer it keeps */
const RUSH = { pull: 3, brake: 2, corner: 1.7, headway: 0.4, react: 0.1 };
/** The road is cleared this far in front of it: those there go as fast, and lights stay green */
const ROAD_CLEAR = 350;
const GREEN_WAVE = 230;
/** Metres of road a direction is read over */
const SPOT_STEP = 0.2;
/** The corner of a block, metres round: what a driver's corner speed is for. Wider ones are taken faster */
const BLOCK = 7;

/** From the usual line to the paving, less a hand's breadth: whoever stops pulls in as far as their width lets them */
const TO_KERB = 1.25;
/** The lane for going round, metres to the left of the usual line */
const PASSING = 3;
/** Metres of road a change of line takes */
const PULL_IN = 9;
const PASS_FROM = 7;
const PASS_TO = 13;
/** Room left between two bodies side by side */
const SIDE_GAP = 0.3;
/** Weaving within the lane */
const WEAVE = 0.12;
/** Seconds stuck behind somebody at the kerb before a tap on the horn */
const TEMPER = 3;
/** Springs: how stiff, how soon they settle, and how far a body dips and leans for each m/s² */
const SPRING = 70;
const DAMPING = 6;
const DIP = 0.008;
const LEAN = 0.01;
/** Longer than this between the axles and the back wheels are put on the line as well: a bus that let them cut the corner would mount the pavement */
const TRAILS = 3.6;
/** As far as the front wheels turn */
const FULL_LOCK = 0.7;

interface Car extends Driver {
  /** Foot to the floor, up to this speed. 0: driving as ever */
  rush: number;
  hurried: Manner;
  s: number;
  speed: number;
  /** m/s², eased, so nobody jumps from one speed to another */
  push: number;
  waiting: number;
  /** The stop it has just left */
  served: number;
  /** Seconds since the road in front came free */
  noticed: number;
  /** Seconds behind somebody at the kerb */
  stuck: number;
  /** Its own numbers, so no two weave or dawdle alike */
  seed: number;
  time: number;
  /** The last change of line: from and to, metres to the left, and where on the loop */
  shift: { from: number; to: number; at: number; over: number };
  dip: number; dipping: number; lean: number; leaning: number;
  /** Seconds held up by somebody, and the times it has honked at them */
  heldUp: number;
  honked: number;
  local: { x: number; y: number; z: number }[];
  half: number; back: number; front: number; top: number;
  x: number; z: number; yaw: number;
}

interface Lead { car: Car; /** Metres between the bumpers */ room: number }

/** The short way round of an angle */
const turn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

const hurry = (m: Manner): Manner => ({ ...m, pull: m.pull * RUSH.pull, brake: Math.min(BRAKE_FIRM, m.brake * RUSH.brake), corner: m.corner * RUSH.corner, headway: m.headway * RUSH.headway, react: RUSH.react });

/** The fastest that still stops within d metres */
const within = (d: number, brake: number): number => Math.sqrt(2 * brake * Math.max(0, d));

/** A place in a vehicle's own space: across it, positive to its left, and along it */
export function toLocal(v: { x: number; z: number; yaw: number }, p: { x: number; z: number }): { across: number; along: number } {
  const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw), dx = p.x - v.x, dz = p.z - v.z;
  return { across: dx * cos - dz * sin, along: dx * sin + dz * cos };
}

/**
 * Vehicles going round a loop, each driven its own way. They keep their distance, pull in to the kerb at their stops, go round
 * whoever stands there, and stop for each other and for whoever is in the road
 */
export class Traffic {
  private readonly cars: Car[];
  private honks: Honk[] = [];
  /** The vehicle the rider is holding on to */
  private held: VehicleState | null = null;

  /** wide: the parts of the loop with a second lane, from and to. Nobody goes round anybody elsewhere. fares: where people wave down a taxi */
  constructor(private readonly loop: StreetPath, drivers: Driver[], private readonly wide: readonly [number, number][] = [], private readonly fares: readonly number[] = [], private readonly signals: readonly Signal[] = []) {
    this.cars = drivers.map((d, i) => {
      const boxes = d.vehicle.bodies.map((b) => ({ at: b.position, e: (b.shapes[0] as Box).halfExtents }));
      return {
        ...d, rush: 0, hurried: hurry(d.manner), stops: [...d.stops], s: loop.wrap(d.start), speed: Math.min(4, d.cruise), push: 0, waiting: 0, served: -1, noticed: 0, stuck: 0, heldUp: 0, honked: 0,
        seed: i * 2.399 + 0.7, time: 0, shift: { from: 0, to: 0, at: loop.wrap(d.start), over: 1 }, dip: 0, dipping: 0, lean: 0, leaning: 0,
        local: boxes.map(({ at }) => ({ x: at.x, y: at.y, z: at.z })),
        half: Math.max(...boxes.map(({ e }) => e.x)),
        back: Math.min(...boxes.map(({ at, e }) => at.z - e.z)), front: Math.max(...boxes.map(({ at, e }) => at.z + e.z)),
        top: Math.max(...boxes.map(({ at, e }) => at.y + e.y)),
        x: 0, z: 0, yaw: 0,
      };
    });
    for (const c of this.cars) { c.vehicle.mesh.rotation.order = 'YXZ'; this.place(c); }
  }

  /** inTheWay: everybody the vehicles have to look out for */
  update(dt: number, inTheWay: readonly Point[]): void {
    const step = Math.min(dt, LONGEST_STEP);
    // Whoever is on the bumper goes along with the traffic: nobody brakes or honks for them
    const h = this.held;
    if (h) inTheWay = inTheWay.filter((p) => { const at = toLocal(h, p); return Math.hypot(at.across, at.along - h.back) > h.half + TOWED_REACH; });
    this.clearTheRoad();
    for (const signal of this.signals) if (signal.update(step, this.greenFor(signal))) for (const { s } of signal.lines) this.wake(s);
    for (const c of this.cars) {
      c.time += step;
      const held = this.roomBefore(c, inTheWay), stop = this.stopLimit(c, step), red = this.redLight(c), lead = this.leader(c);
      this.steer(c, lead);
      const soft = Math.min(this.cruise(c), this.corner(c, this.manner(c).brake), stop.soft, red.soft, this.follow(c, lead));
      const hard = Math.min(this.corner(c, BRAKE_FIRM), stop.hard, red.hard, this.narrows(c), lead ? within(lead.room - GAP_LEAST, BRAKE_FIRM) : Infinity, within(held - CLEAR, BRAKE_HARD));
      const was = c.speed, { x, z, yaw } = c;
      c.speed = Math.max(0, was - BRAKE_MOST * step, Math.min(this.pedals(c, soft, hard, step), hard));
      if (c.speed < was - 1e-6) c.push = Math.min(c.push, Math.max(-BRAKE_MOST, (c.speed - was) / step));
      c.s = this.loop.wrap(c.s + c.speed * step);
      this.place(c, true);
      if (c.speed > 0) this.roll(c, x, z, yaw);
      this.ride(c, step > 0 ? (c.speed - was) / step : 0, turn(c.yaw - yaw) * c.speed / (step || 1), step);
      this.complain(c, held < CLEAR + 0.5 && c.speed < 0.3, step);
      this.grumble(c, lead, step);
    }
  }

  /** Honks since the last call */
  consumeHonks(): Honk[] { const h = this.honks; this.honks = []; return h; }

  /** Moves someone out of any vehicle that has driven into them. feetY: people standing on a roof are left there */
  push(p: { x: number; z: number }, feetY: number, radius: number): Knock | null {
    for (const c of this.cars) {
      if (feetY > c.top - 0.1 || c === this.held) continue;
      const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), { across, along } = toLocal(c, p);
      const out = [c.half + radius - across, across + c.half + radius, c.front + radius - along, along - c.back + radius];
      const least = Math.min(...out);
      if (least <= 0) continue;
      const nose = least === out[2];
      const toX = least === out[0] ? least : least === out[1] ? -least : 0;
      const toZ = toX !== 0 ? 0 : nose ? least : -least;
      p.x += toX * cos + toZ * sin;
      p.z += -toX * sin + toZ * cos;
      return { speed: c.speed, nose };
    }
    return null;
  }

  get vehicles(): readonly VehicleState[] { return this.cars; }

  /** Somebody took hold of this vehicle, or with null let go of it */
  hold(v: VehicleState | null): void { this.held = v; }

  /** Where a place on a vehicle will be dt from now, and the way and how fast it moves: a tail swings out in a corner */
  spot(v: VehicleState, across: number, along: number, dt: number): { x: number; z: number; yaw: number; speed: number } {
    const s = v.s + v.speed * Math.min(dt, LONGEST_STEP);
    const next = this.trail(v as Car, s, v);
    const [a, b] = [next, this.trail(v as Car, s + SPOT_STEP, next)].map((c) => {
      const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
      return { x: c.x + across * cos + along * sin, z: c.z - across * sin + along * cos };
    });
    const dx = b.x - a.x, dz = b.z - a.z;
    return { ...a, yaw: Math.atan2(dx, dz), speed: v.speed * Math.hypot(dx, dz) / SPOT_STEP };
  }

  /** Whoever has a rider on the bumper steps on it, and so does everybody in front of them */
  private clearTheRoad(): void {
    const h = this.held as Car | null;
    for (const c of this.cars) c.rush = h && (c === h || this.loop.wrap(c.s - h.s) < ROAD_CLEAR) ? Math.max(h.manner.flat, c === h ? 0 : c.manner.flat) : 0;
  }

  /** Somebody in a hurry is on the way to this light */
  private greenFor(signal: Signal): boolean {
    const h = this.held;
    return !!h && signal.lines.some(({ s }) => this.loop.wrap(s - h.s) < GREEN_WAVE);
  }

  private manner(c: Car): Manner { return c.rush ? c.hurried : c.manner; }

  /** A little faster, a little slower, as people are */
  private cruise(c: Car): number { return (c.rush || c.cruise) * (1 + 0.1 * Math.sin(c.time * 0.21 + c.seed * 3) + 0.05 * Math.sin(c.time * 0.57 + c.seed)); }

  private corner(c: Car, brake: number): number {
    // Still in the corner until the back wheels are out of it
    let most = Infinity;
    for (const at of c.vehicle.axles) for (const { left, r } of this.loop.corners(c.s + at, 30)) most = Math.min(most, Math.sqrt(this.manner(c).corner ** 2 * (r / BLOCK) + 2 * brake * left));
    return most;
  }

  /** What the feet make of it: the pedals go down and come up, they do not switch */
  private pedals(c: Car, soft: number, hard: number, dt: number): number {
    if (c.speed < 0.4 && Math.min(soft, hard) < 0.35) { c.noticed = 0; c.push = 0; return 0; }
    if (c.speed === 0 && c.waiting <= 0) {
      c.noticed += dt;
      if (c.noticed < this.manner(c).react) return 0;
    } else c.noticed = 0;
    const { pull, brake } = this.manner(c);
    const want = Math.max(-brake * 1.6, Math.min(pull * (1 - 0.6 * (c.speed / (c.rush || Math.max(c.cruise, c.speed))) ** 2), (soft - c.speed) / 0.35));
    c.push += Math.max(-JERK_DOWN * dt, Math.min((c.rush ? 4 : 1) * JERK_UP * dt, want - c.push));
    return c.speed + c.push * dt;
  }

  /** The nearest vehicle in front that is on the line this one is about to take */
  private leader(c: Car): Lead | null {
    let best: Lead | null = null;
    for (const o of this.cars) {
      if (o === c) continue;
      const room = this.loop.wrap(o.s + o.back - (o === this.held ? TOWED_TAIL : 0) - c.s - c.front);
      if (room > this.loop.length / 2 || (best && room >= best.room)) continue;
      // Side by side on the way past it, or not
      let apart = Infinity;
      for (const at of [o.back - 0.5, 0, o.front + 0.5]) apart = Math.min(apart, Math.abs(this.line(c, o.s + at) - this.line(o, o.s + at)));
      if (apart < c.half + o.half + SIDE_GAP || (room > GAP_LEAST && c.shift.to !== PASSING && this.asking(o))) best = { car: o, room };
    }
    return best;
  }

  private follow(c: Car, lead: Lead | null): number {
    if (!lead) return Infinity;
    const v = lead.car.speed, d = lead.room - GAP - v * this.manner(c).headway;
    return d > 0 ? Math.sqrt(v ** 2 + 2 * this.manner(c).brake * d) : Math.max(0, v + d);
  }

  /** At the kerb, or about to be */
  private pullingUp(o: Car): boolean { return o.waiting > 0 || o.shift.to < 0; }

  /** Picks a line: in to the kerb for a stop, back out, or round somebody standing there */
  private steer(c: Car, lead: Lead | null): void {
    const { shift } = c, nose = c.s + c.vehicle.axles[1];
    // One thing at a time, all the way to the back wheels
    if (shift.from !== shift.to) {
      if (this.since(c.s + c.vehicle.axles[0], shift.at) < shift.over) return;
      shift.from = shift.to;
    }
    const go = (to: number, over: number) => { c.shift = { from: shift.to, to, at: this.loop.wrap(nose), over }; };
    if (shift.to === PASSING) { if (this.free(c, 0, this.asking(c) ? GAP_LEAST / 2 : 2, PULL_IN + 2)) go(0, PULL_IN); return; }
    if (shift.to < 0) { if (c.waiting <= 0 && (c.served >= 0 || c.rush) && c.speed > 0) go(0, PULL_IN); return; }
    const next = Math.min(Infinity, ...c.stops.map((at, i) => (i === c.served ? Infinity : this.loop.wrap(at - c.s))));
    if (!c.rush && next < PULL_IN + 3 && next > PULL_IN - 4) { go(Math.min(-0.05, c.half - TO_KERB), PULL_IN); return; }
    if (!c.manner.passes || !lead || !this.pullingUp(lead.car) || lead.room < PASS_FROM || lead.room > PASS_TO + 3 || next < 45) return;
    // Past it and back in again before the road narrows
    const over = this.loop.wrap(c.s + c.front) + lead.room + lead.car.front - lead.car.back + 2 * PULL_IN + 6;
    if (over > this.narrow(c.s + c.back)) return;
    // No use if the road in front of them is full too
    const landing = this.since(lead.car.s, c.s) + lead.car.front, needs = c.front - c.back + PULL_IN + 4;
    if (this.cars.some((o) => { const d = this.since(o.s, c.s); return o !== c && o !== lead.car && d + o.front > landing && d + o.back < landing + needs; })) return;
    if (this.free(c, PASSING, 12, lead.room + 8)) go(PASSING, Math.min(PASS_TO, lead.room - 0.5));
  }

  /** Standing at the end of the second lane: whoever comes along lets one in */
  private asking(o: Car): boolean { return o.shift.to === PASSING && o.speed < 1 && this.narrow(o.s) - this.loop.wrap(o.s + o.front) < PULL_IN + 3; }

  /** Still in the second lane where it ends: waits there to be let in */
  private narrows(c: Car): number { return c.shift.to === PASSING ? within(this.narrow(c.s) - this.loop.wrap(c.s + c.front) - PULL_IN, BRAKE_FIRM) : Infinity; }

  /** Where the second lane at this place ends; nowhere if there is none */
  private narrow(s: number): number { const at = this.loop.wrap(s); return this.wide.find(([from, to]) => at >= from && at < to)?.[1] ?? -Infinity; }

  /** Nobody on that line, from so far behind to so far in front */
  private free(c: Car, line: number, behind: number, ahead: number): boolean {
    return this.cars.every((o) => {
      if (o === c || Math.min(Math.abs(this.line(o, o.s) - line), Math.abs(o.shift.to - line)) > c.half + o.half + SIDE_GAP) return true;
      const d = this.since(o.s, c.s);
      return d + o.front < c.back - behind || d + o.back > c.front + ahead;
    });
  }

  /** Metres from one place on the loop to another, less than nothing when it is behind */
  private since(s: number, from: number): number { const d = this.loop.wrap(s - from); return d > this.loop.length / 2 ? d - this.loop.length : d; }

  /** How far to the left of the loop a vehicle drives at a place on it */
  private line(c: Car, s: number): number {
    const { from, to, at, over } = c.shift, t = Math.max(0, Math.min(1, this.since(s, at) / over));
    const turns = Math.round(this.loop.length / 60) + Math.floor(c.seed) % 4;
    return from + (to - from) * t * t * (3 - 2 * t) + Math.min(WEAVE, (1.35 - c.half) / 2) * Math.sin((s / this.loop.length) * Math.PI * 2 * turns + c.seed);
  }

  private stopLimit(c: Car, dt: number): { soft: number; hard: number } {
    if (c.waiting > 0) {
      // Not into somebody on the way round it
      c.waiting = c.rush && this.free(c, 0, 5, PULL_IN) ? 0 : c.waiting - dt;
      if (c.waiting > 0) return { soft: 0, hard: 0 };
      if (c.hails) this.nextFare(c);
      return { soft: Infinity, hard: Infinity };
    }
    let soft = Infinity, hard = Infinity;
    // Not now
    if (c.rush) return { soft, hard };
    c.stops.forEach((stop, i) => {
      const left = this.since(stop, c.s);
      if (i === c.served) { if (Math.abs(left) > 10) c.served = -1; return; }
      // Behind it, or let go too late to pull up there
      if (left < -1 || left < c.speed ** 2 / (2 * BRAKE_MOST) - 0.5) return;
      if (left < 0.12) { c.waiting = c.dwell * (0.8 + 0.4 * Math.abs(Math.sin(c.time + c.seed))); c.served = i; soft = hard = 0; }
      else { soft = Math.min(soft, within(left, c.manner.brake)); hard = Math.min(hard, within(left, BRAKE_FIRM)); }
    });
    return { soft, hard };
  }

  /** Stops at the line, unless it is too close to */
  private redLight(c: Car): { soft: number; hard: number } {
    for (const { lines } of this.signals) for (const { s, red } of lines) {
      // Below zero: a long frame rolled its nose on to the paint. It still waits
      const left = this.since(s, c.s + c.front);
      const stops = left > c.speed ** 2 / (2 * BRAKE_FIRM) - 0.3 || (left > -1.5 && c.speed < 1);
      if (red && left < 60 && stops) return { soft: within(left - 0.3, this.manner(c).brake), hard: within(left, BRAKE_FIRM) };
    }
    return { soft: Infinity, hard: Infinity };
  }

  /** The light is green, and whoever is second at the line lets the first one know */
  private wake(line: number): void {
    const queue = this.cars.filter((c) => c.speed < 0.3 && c.waiting <= 0 && this.loop.wrap(line - c.s) < 28).sort((a, b) => this.loop.wrap(line - a.s) - this.loop.wrap(line - b.s));
    const second = queue[1];
    if (second && !this.pullingUp(queue[0])) this.honks.push({ x: second.x, z: second.z, pitch: second.horn, why: 'kerb' });
  }

  /** One of the places further on */
  private nextFare(c: Car): void {
    const on = this.fares.filter((s) => this.loop.wrap(s - c.s) > 60);
    if (!on.length) return;
    c.stops[c.served] = on[Math.floor(on.length * Math.abs(Math.sin(c.time * 1.7 + c.seed))) % on.length];
    c.served = -1;
  }

  /** Metres of free road in front of the bumper, as far as it needs to look */
  private roomBefore(c: Car, people: readonly Point[]): number {
    const look = c.speed ** 2 / (2 * BRAKE_HARD) + CLEAR + 2;
    let room = Infinity;
    for (const p of people) {
      if (p.y > c.top - 0.1 || Math.hypot(p.x - c.x, p.z - c.z) > c.front + look + 3) continue;
      for (let d = 0; d <= look && d < room; d += LOOK_STEP) {
        const at = this.path(c, c.s + c.front + d);
        if (Math.hypot(p.x - at.x, p.z - at.z) < c.half + SIDE_CLEAR) room = d;
      }
    }
    return room;
  }

  private complain(c: Car, held: boolean, dt: number): void {
    if (!held || c.waiting > 0) { c.heldUp = 0; c.honked = 0; return; }
    c.heldUp += dt;
    if (c.honked >= HONKS || c.heldUp < PATIENCE + c.honked * HONK_EVERY) return;
    c.honked++;
    this.honks.push({ x: c.x, z: c.z, pitch: c.horn, why: 'road' });
  }

  /** Behind somebody at the kerb with no way round: one tap on the horn */
  private grumble(c: Car, lead: Lead | null, dt: number): void {
    const stuck = c.speed < 0.3 && c.waiting <= 0 && !!lead && lead.room < GAP + 4 && this.pullingUp(lead.car);
    const before = c.stuck, limit = TEMPER + 3 * Math.abs(Math.sin(c.seed));
    c.stuck = stuck ? c.stuck + dt : 0;
    if (before < limit && c.stuck >= limit) this.honks.push({ x: c.x, z: c.z, pitch: c.horn, why: 'kerb' });
  }

  /** The body goes on where the wheels do not: down at the front under braking, over in a corner */
  private ride(c: Car, forward: number, sideways: number, dt: number): void {
    const v = c.vehicle, body = v.sprung ?? v.mesh, stiff = v.sprung ? 1 : 0.6;
    const clamp = (a: number) => Math.max(-4, Math.min(4, a));
    for (let left = dt; left > 1e-6; left -= 1 / 60) {
      const h = Math.min(left, 1 / 60);
      c.dipping += ((-clamp(forward) * DIP * stiff - c.dip) * SPRING - c.dipping * DAMPING) * h;
      c.leaning += ((clamp(sideways) * LEAN * stiff - c.lean) * SPRING - c.leaning * DAMPING) * h;
      c.dip += c.dipping * h;
      c.lean += c.leaning * h;
    }
    body.rotation.x = c.dip;
    body.rotation.z = c.lean;
  }

  /** Each wheel turns by the road that went by under it, so the outer ones go further round a corner. The front ones point where their axle is going */
  private roll(c: Car, wasX: number, wasZ: number, wasYaw: number): void {
    const { wheels, axles } = c.vehicle;
    if (!wheels?.length) return;
    const steerAt = (axle: number) => {
      const a = this.path(c, c.s + axle + SPOT_STEP / 2), b = this.path(c, c.s + axle - SPOT_STEP / 2);
      return Math.max(-FULL_LOCK, Math.min(FULL_LOCK, turn(Math.atan2(a.x - b.x, a.z - b.z) - c.yaw)));
    };
    const steer = steerAt(axles[1]), long = axles[1] - axles[0];
    // The back axle of a long one steers along, as on real city buses, so nothing scrubs sideways
    const back = long > TRAILS ? steerAt(axles[0]) : 0;
    const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), sinWas = Math.sin(wasYaw), cosWas = Math.cos(wasYaw), bend = (Math.tan(steer) - Math.tan(back)) / long;
    for (const { hub, radius, steers } of wheels) {
      const { x, z } = hub.position;
      const wentX = c.x + x * cos + z * sin - (wasX + x * cosWas + z * sinWas), wentZ = c.z - x * sin + z * cos - (wasZ - x * sinWas + z * cosWas);
      // Both front wheels go round the same middle, so the inner one turns further
      const way = c.yaw + Math.atan(Math.tan(steers ? steer : back) / (1 - bend * x));
      hub.rotation.y = way - c.yaw;
      hub.rotation.x = (hub.rotation.x + (wentX * Math.sin(way) + wentZ * Math.cos(way)) / radius) % (Math.PI * 2);
    }
  }

  /** A place on the line it drives, which is not quite the middle of the lane */
  private path(c: Car, s: number): { x: number; z: number } {
    const { x, z, yaw } = this.loop.at(s), left = this.line(c, s);
    return { x: x + Math.cos(yaw) * left, z: z - Math.sin(yaw) * left };
  }

  /** Both axles on the line */
  private stand(c: Car, s: number): { x: number; z: number; yaw: number } {
    const [back, front] = c.vehicle.axles, a = this.path(c, s + front), b = this.path(c, s + back), yaw = Math.atan2(a.x - b.x, a.z - b.z);
    return { x: a.x - Math.sin(yaw) * front, z: a.z - Math.cos(yaw) * front, yaw };
  }

  /** From where it was to s. The front axle is on the line and pulls the back one after it, which never slides sideways */
  private trail(c: Car, s: number, was: { x: number; z: number; yaw: number }): { x: number; z: number; yaw: number } {
    const [back, front] = c.vehicle.axles;
    if (front - back > TRAILS) return this.stand(c, s);
    const nose = this.path(c, s + front), yaw = Math.atan2(nose.x - was.x - Math.sin(was.yaw) * back, nose.z - was.z - Math.cos(was.yaw) * back);
    return { x: nose.x - Math.sin(yaw) * front, z: nose.z - Math.cos(yaw) * front, yaw };
  }

  private place(c: Car, driven = false): void {
    Object.assign(c, driven ? this.trail(c, c.s, c) : this.stand(c, c.s));
    const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
    c.vehicle.mesh.position.set(c.x, 0, c.z);
    c.vehicle.mesh.rotation.y = c.yaw;
    c.vehicle.bodies.forEach((body, i) => {
      const { x, y, z } = c.local[i];
      body.position.set(c.x + x * cos + z * sin, y, c.z - x * sin + z * cos);
      body.quaternion.set(0, Math.sin(c.yaw / 2), 0, Math.cos(c.yaw / 2));
      body.aabbNeedsUpdate = true;
    });
  }
}
