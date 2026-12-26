/** A bend in the street: where its two sides would meet, and how wide it is taken */
export interface Bend { x: number; z: number; r: number }
export interface PathPoint { x: number; z: number; /** 0 faces +Z, PI/2 faces +X */ yaw: number }

/** Taken tighter than this, a bend is one to slow down for */
const SHARP = 13;

interface Piece { at: number; length: number; x: number; z: number; yaw: number; /** Radius, more than nothing to the left. 0: straight on */ r: number }

/** A closed line along the streets: straight from bend to bend, and round each of them */
export class StreetPath {
  readonly length: number;
  private readonly pieces: Piece[] = [];

  /** s = 0 is where the first bend ends */
  constructor(bends: readonly Bend[]) {
    const n = bends.length, yawTo = (i: number): number => { const a = bends[i % n], b = bends[(i + 1) % n]; return Math.atan2(b.x - a.x, b.z - a.z); };
    const cut = bends.map((b, i) => { const turn = short(yawTo(i) - yawTo(i + n - 1)); return { turn, t: b.r * Math.tan(Math.abs(turn) / 2) }; });
    let at = 0;
    for (let i = 0; i < n; i++) {
      const a = bends[i], j = (i + 1) % n, b = bends[j], yaw = yawTo(i), sin = Math.sin(yaw), cos = Math.cos(yaw);
      const room = Math.hypot(b.x - a.x, b.z - a.z) - cut[i].t - cut[j].t, length = Math.max(0, room);
      if (room < -1e-6) throw new Error(`the bends at ${a.x}, ${a.z} and ${b.x}, ${b.z} run into each other`);
      this.pieces.push({ at, length, x: a.x + sin * cut[i].t, z: a.z + cos * cut[i].t, yaw, r: 0 });
      at += length;
      const { turn, t } = cut[j], round = Math.abs(turn) * b.r;
      if (round > 1e-6) this.pieces.push({ at, length: round, x: b.x - sin * t, z: b.z - cos * t, yaw, r: Math.sign(turn) * b.r });
      at += round;
    }
    this.length = at;
  }

  wrap(s: number): number { return ((s % this.length) + this.length) % this.length; }

  at(s: number): PathPoint {
    const on = this.wrap(s), p = this.pieces[this.piece(on)], d = on - p.at;
    if (!p.r) return { x: p.x + Math.sin(p.yaw) * d, z: p.z + Math.cos(p.yaw) * d, yaw: p.yaw };
    const yaw = p.yaw + d / p.r;
    // Left of the way it goes is (cos, -sin)
    return { x: p.x + (Math.cos(p.yaw) - Math.cos(yaw)) * p.r, z: p.z - (Math.sin(p.yaw) - Math.sin(yaw)) * p.r, yaw };
  }

  /** How far round the place on the line nearest to this one is. toward: only where it goes that way, as the other lane may be nearer */
  near(x: number, z: number, toward?: 'east' | 'west'): number {
    let best = 0, least = Infinity;
    for (let s = 0; s < this.length; s += 0.5) {
      const p = this.at(s), d = Math.hypot(p.x - x, p.z - z);
      if (d < least && (!toward || Math.sin(p.yaw) * (toward === 'east' ? 1 : -1) > 0.5)) { least = d; best = s; }
    }
    const p = this.at(best);
    return this.wrap(best + (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw));
  }

  /** Corners from here on: metres to each, none if in it, and how wide it is */
  corners(s: number, within: number): { left: number; r: number }[] {
    const on = this.wrap(s), first = this.piece(on), n = this.pieces.length, out: { left: number; r: number }[] = [];
    for (let i = 0; i < n; i++) {
      const p = this.pieces[(first + i) % n], left = i === 0 ? 0 : this.wrap(p.at - on);
      if (left > within) break;
      if (p.r && Math.abs(p.r) < SHARP) out.push({ left, r: Math.abs(p.r) });
    }
    return out;
  }

  private piece(on: number): number {
    let i = this.pieces.length - 1;
    while (i > 0 && this.pieces[i].at > on) i--;
    return i;
  }
}

const short = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
