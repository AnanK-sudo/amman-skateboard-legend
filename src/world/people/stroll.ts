/** Somewhere people may walk about: a pavement or the edge of a square, all at one height */
export interface Area { x0: number; x1: number; z0: number; z1: number; y: number }
export interface Flat { x: number; z: number }
export type Ground = (x: number, z: number, fromY: number) => { y: number } | null;

/** Metres across one square of the map */
const CELL = 0.5;
/** A square is free if the first thing under a hand held overhead is the pavement itself */
const OVERHEAD = 2.1, FLAT = 0.13;
/** Squares looked at in a frame, by four rays each or a bollard slips between them, so that finding the way never costs a hitch */
const LOOKS = 14;
/** A walk shorter than this is not worth setting off for */
const WORTH = 6;
/** Metres kept from others, and how far ahead they are seen coming */
const KEEP = 0.75, SEES = 2.4;
/** Seconds without getting on before somewhere else will do, and how long a stop to look round lasts at most */
const STUCK = 2.5, PAUSE = 5;
const SQRT2 = Math.SQRT2;
const QUARTERS = [-CELL / 4, CELL / 4].flatMap((a) => [[a, -CELL / 4], [a, CELL / 4]]);

/** Which squares of an area can be walked on. Looked up by ray a few at a time */
export class WalkMap {
  private readonly across: number;
  private readonly down: number;
  private readonly open: Uint8Array;
  private clear: Uint8Array | null = null;
  private looked = 0;

  constructor(readonly area: Area, private readonly ground: Ground, private readonly taken: readonly Flat[] = []) {
    this.across = Math.max(1, Math.floor((area.x1 - area.x0) / CELL));
    this.down = Math.max(1, Math.floor((area.z1 - area.z0) / CELL));
    this.open = new Uint8Array(this.across * this.down);
  }

  get ready(): boolean { return this.clear !== null; }

  look(most = LOOKS): void {
    if (this.clear) return;
    for (const end = Math.min(this.open.length, this.looked + most); this.looked < end; this.looked++) {
      const { x, z } = this.middle(this.looked);
      this.open[this.looked] = QUARTERS.every(([a, b]) => { const hit = this.ground(x + a, z + b, this.area.y + OVERHEAD); return hit && Math.abs(hit.y - this.area.y) < FLAT; }) && !this.taken.some((t) => Math.hypot(t.x - x, t.z - z) < 0.6) ? 1 : 0;
    }
    if (this.looked < this.open.length) return;
    // Shoulders need room: whatever touches something solid is out
    this.clear = this.open.map((o, i) => {
      const cx = i % this.across, cz = Math.floor(i / this.across);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, nz = cz + dz;
        if (nx >= 0 && nz >= 0 && nx < this.across && nz < this.down && !this.open[nz * this.across + nx]) return 0;
      }
      return o;
    });
  }

  free(x: number, z: number): boolean { const i = this.at(x, z); return i >= 0 && this.clear !== null && this.clear[i] === 1; }

  /** Any free place, or null if there is none */
  somewhere(random: () => number): Flat | null {
    for (let tries = 0; tries < 40; tries++) {
      const i = Math.floor(random() * this.open.length);
      if (this.clear?.[i]) return this.middle(i);
    }
    return null;
  }

  /** The corners of the shortest way round everything solid, or null if there is none */
  way(from: Flat, to: Flat): Flat[] | null {
    const start = this.nearest(from), goal = this.at(to.x, to.z);
    if (start < 0 || goal < 0 || !this.clear?.[goal]) return null;
    const cost = new Map([[start, 0]]), came = new Map<number, number>(), done = new Set<number>();
    const gx = goal % this.across, gz = Math.floor(goal / this.across);
    const rest = (i: number) => { const a = Math.abs(i % this.across - gx), b = Math.abs(Math.floor(i / this.across) - gz); return Math.max(a, b) + (SQRT2 - 1) * Math.min(a, b); };
    // Smallest first: a heap of [guess, square]
    const heap: [number, number][] = [[rest(start), start]];
    const push = (e: [number, number]) => { let i = heap.push(e) - 1; while (i > 0) { const up = (i - 1) >> 1; if (heap[up][0] <= heap[i][0]) break; [heap[up], heap[i]] = [heap[i], heap[up]]; i = up; } };
    const pop = () => {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) { const l = i * 2 + 1; if (l >= heap.length) break; const s = l + 1 < heap.length && heap[l + 1][0] < heap[l][0] ? l + 1 : l; if (heap[s][0] >= heap[i][0]) break; [heap[s], heap[i]] = [heap[i], heap[s]]; i = s; }
      }
      return top[1];
    };
    while (heap.length) {
      const i = pop();
      if (i === goal) break;
      if (done.has(i)) continue;
      done.add(i);
      const cx = i % this.across, cz = Math.floor(i / this.across), so = cost.get(i)!;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, nz = cz + dz, n = nz * this.across + nx;
        if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= this.across || nz >= this.down || !this.clear![n]) continue;
        const c = so + (dx && dz ? SQRT2 : 1);
        if (c >= (cost.get(n) ?? Infinity)) continue;
        cost.set(n, c); came.set(n, i); push([c + rest(n), n]);
      }
    }
    if (!cost.has(goal)) return null;
    const squares = [goal];
    for (let i = goal; i !== start;) squares.unshift(i = came.get(i)!);
    // Pulled tight: straight to the furthest place that can be seen
    const points = squares.map((i) => this.middle(i)), out: Flat[] = [];
    for (let i = 0; i < points.length - 1;) {
      let j = points.length - 1;
      while (j > i + 1 && !this.sees(points[i], points[j])) j--;
      out.push(points[i = j]);
    }
    return out;
  }

  private sees(a: Flat, b: Flat): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL * 0.5));
    for (let i = 1; i < n; i++) if (!this.free(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
    return true;
  }

  /** The free square nearest to a place up to 2 m away, or -1 */
  private nearest({ x, z }: Flat): number {
    let best = -1, least = Infinity;
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const i = this.at(x + dx * CELL, z + dz * CELL);
      if (i >= 0 && this.clear?.[i] && dx * dx + dz * dz < least) { least = dx * dx + dz * dz; best = i; }
    }
    return best;
  }

  private at(x: number, z: number): number {
    const cx = Math.floor((x - this.area.x0) / CELL), cz = Math.floor((z - this.area.z0) / CELL);
    return cx < 0 || cz < 0 || cx >= this.across || cz >= this.down ? -1 : cz * this.across + cx;
  }
  private middle(i: number): Flat { return { x: this.area.x0 + (i % this.across + 0.5) * CELL, z: this.area.z0 + (Math.floor(i / this.across) + 0.5) * CELL }; }
}

/** Somebody with somewhere to go: picks a place, finds the way, steps round whoever is on it, stops a moment, sets off again */
export class Stroller {
  private path: Flat[] = [];
  private rest = 0;
  private slow = 0;
  private seed: number;
  /** Metres a second just now, and the way they go */
  speed = 0;
  heading = 0;

  constructor(readonly map: WalkMap, private readonly pace: number, seed: number) { this.seed = (seed * 9301 + 49297) % 233280; }

  /** at: where they are, which it moves. others: everybody they should not walk into */
  update(dt: number, at: Flat, others: readonly Flat[]): void {
    this.speed = 0;
    if (!this.path.length) {
      if ((this.rest -= dt) > 0) return;
      const to = this.map.somewhere(this.random);
      if (to && Math.hypot(to.x - at.x, to.z - at.z) > WORTH) this.path = this.map.way(at, to) ?? [];
      if (!this.path.length) { this.rest = 0.5; return; }
      this.slow = 0;
    }
    const next = this.path[0];
    let dx = next.x - at.x, dz = next.z - at.z;
    const left = Math.hypot(dx, dz);
    if (left < 0.3) {
      this.path.shift();
      if (!this.path.length) this.rest = this.random() * PAUSE;
      return;
    }
    dx /= left; dz /= left;
    // To one side of whoever is ahead: away from them, or to the right when dead ahead, as the other one does too
    let sx = 0, sz = 0;
    for (const o of others) {
      const ox = o.x - at.x, oz = o.z - at.z, far = Math.hypot(ox, oz), ahead = ox * dx + oz * dz, side = ox * -dz + oz * dx;
      if (far > SEES || far < 1e-3 || ahead < -0.2 || Math.abs(side) > KEEP) continue;
      const way = side > 0.05 ? -1 : side < -0.05 ? 1 : 1, push = (1 - Math.abs(side) / KEEP * 0.5) * (1 - far / SEES) * 2.2;
      sx += -dz * way * push; sz += dx * way * push;
      if (far < KEEP) { sx -= ox / far * (KEEP - far) * 3; sz -= oz / far * (KEEP - far) * 3; }
    }
    let vx = dx + sx, vz = dz + sz;
    const size = Math.max(1, Math.hypot(vx, vz));
    vx = vx / size * this.pace; vz = vz / size * this.pace;
    const ok = (x: number, z: number) => this.map.free(x, z) || !this.map.free(at.x, at.z);
    let x = at.x + vx * dt, z = at.z + vz * dt;
    if (!ok(x, z)) { if (ok(x, at.z)) z = at.z; else if (ok(at.x, z)) x = at.x; else { x = at.x; z = at.z; } }
    const went = Math.hypot(x - at.x, z - at.z);
    at.x = x; at.z = z;
    if (went > 1e-5) { this.speed = went / dt; this.heading = Math.atan2(vx, vz); }
    this.slow = Math.hypot(next.x - x, next.z - z) < left - this.pace * dt * 0.3 ? Math.max(0, this.slow - dt) : this.slow + dt;
    if (this.slow > STUCK) this.path = [];
  }

  private readonly random = (): number => (this.seed = (this.seed * 9301 + 49297) % 233280) / 233280;
}
