import * as THREE from 'three';

// The ride down from the Citadel, in the zone's own coordinates: it runs toward +X, z is to its right.
// Drawn like a pen on paper: each step goes on from where the last one stopped, at the angle it stopped at.

export interface CoursePoint { x: number; y: number }
/** One unbroken surface. The board flies from the end of one to the start of the next */
export interface CoursePiece { name: string; points: CoursePoint[]; /** Half its width */ half: number; /** Low walls down both sides */ walled: boolean }

const rad = THREE.MathUtils.degToRad;
/** Metres between the points of a bend: closer than this and the board feels nothing more */
const FINE = 0.5;
const COARSE = 2;

class Pen {
  readonly pieces: CoursePiece[] = [];
  /** Radians, positive climbing */
  private angle = 0;
  constructor(public x: number, public y: number) {}

  piece(name: string, half: number, walled: boolean, angleDeg = 0): this {
    this.angle = rad(angleDeg);
    this.pieces.push({ name, half, walled, points: [{ x: this.x, y: this.y }] });
    return this;
  }

  private to(x: number, y: number): void { this.x = x; this.y = y; this.pieces[this.pieces.length - 1].points.push({ x, y }); }

  /** Straight on, metres over the ground */
  on(run: number): this {
    const n = Math.max(1, Math.ceil(run / COARSE)), x = this.x, y = this.y, rise = Math.tan(this.angle);
    for (let i = 1; i <= n; i++) this.to(x + (run * i) / n, y + (run * i * rise) / n);
    return this;
  }

  /** Straight on until it is this high */
  downTo(y: number): this { return this.on((y - this.y) / Math.tan(this.angle)); }

  bend(toDeg: number, radius: number): this {
    const from = this.angle, by = rad(toDeg) - from, n = Math.max(2, Math.ceil((Math.abs(by) * radius) / FINE)), s = Math.sign(by), x = this.x, y = this.y;
    for (let i = 1; i <= n; i++) {
      const a = from + (by * i) / n;
      this.to(x + s * radius * (Math.sin(a) - Math.sin(from)), y - s * radius * (Math.cos(a) - Math.cos(from)));
    }
    this.angle = rad(toDeg);
    return this;
  }

  /** Lifts the pen: along, and down */
  jump(dx: number, dy: number): this { this.x += dx; this.y += dy; return this; }
}

const STREET = 5, RAMP = 6, LANDING = 9;
/** How far the big jump is from lip to landing, and how high above the road both are */
export const MEGA = { gap: 21, lip: 22, dive: 42, steep: 16, throw: 28, land: 30, wall: 9 };

function draw(top: number): Pen {
  const p = new Pen(-268, top);
  // Down through the old houses, with two flights to jump and a rail between them
  p.piece('street', STREET, true).on(12).bend(-9, 24).on(30).bend(4, 14).on(2.5);
  p.jump(0.02, -1.5).piece('first landing', STREET, true, -15).on(12).bend(-7, 24).on(34).bend(-10, 24).on(26).bend(-6, 24).on(18).bend(6, 14).on(2.5);
  p.jump(0.02, -2.2).piece('second landing', STREET, true, -17).on(13).bend(-5, 24).on(12).bend(0, 24).on(10);
  // The mega ramp
  p.bend(-MEGA.dive, 14).on(MEGA.steep).bend(MEGA.throw, 18).on(1.5);
  return p;
}

// Drawn once to see how far down the lip comes out, then again from the height that puts it where it should be
const TOP = MEGA.lip - draw(0).y;
const pen = draw(TOP);
export const LIP: CoursePoint = { x: pen.x, y: pen.y };
pen.jump(MEGA.gap, 0).piece('mega landing', LANDING, false).on(1.5).bend(-MEGA.land, 10).downTo(4).bend(0, 4 / (1 - Math.cos(rad(MEGA.land))));
export const LANDED: CoursePoint = { x: pen.x, y: pen.y };

export const COURSE: readonly CoursePiece[] = pen.pieces;
export const START: CoursePoint = { x: COURSE[0].points[0].x, y: TOP };
/** Where the street stops being on the hill and the ramp stands by itself */
export const HILL_END = (() => { const p = COURSE[2].points, flat = p.findIndex((q, i) => i > 0 && Math.abs(q.y - p[i - 1].y) < 1e-6); return p[flat].x + 9; })();
/** The wall at the end that throws the rider straight up: its foot */
export const WALL_FOOT = LANDED.x + 40;

/** The road swings from side to side: from one x to the next it goes over to that z. Straight wherever there is something to jump or grind */
const first = COURSE[1].points[0].x, second = COURSE[2].points[0].x;
/** The straight stretch with the rail down the middle of it */
export const RAIL = { from: first + 58, to: first + 74, high: 0.55 };
const SWINGS: [from: number, to: number, z: number][] = [[first + 14, first + 46, 7], [RAIL.to + 4, second - 6, -1], [second + 14, second + 30, 0]];

export function centreAt(x: number): number {
  let z = 0;
  for (const [a, b, to] of SWINGS) z += (to - z) * THREE.MathUtils.smootherstep(x, a, b);
  return z;
}

/** Height of the course at x, or null over a gap */
export function heightAt(x: number): number | null {
  for (const { points: p } of COURSE) {
    if (x < p[0].x || x > p[p.length - 1].x) continue;
    const i = Math.max(1, p.findIndex((q) => q.x >= x)), a = p[i - 1], b = p[i];
    return a.y + ((b.y - a.y) * (x - a.x)) / Math.max(1e-6, b.x - a.x);
  }
  return null;
}
