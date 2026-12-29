import * as THREE from 'three';

export interface GrindableObject {
  grindPath: { start: THREE.Vector3; end: THREE.Vector3 };
}

export interface GrindRider {
  /** Heading; the grind goes the way along the line that is closest to it */
  yaw: number;
  /** Metres per second along the line */
  speed: number;
  /** False while catching a line would be a bail (mid flip, grab or spin) */
  ready: boolean;
}

export interface GrindPoint {
  position: THREE.Vector3;
  /** Direction of travel along the line */
  yaw: number;
}

/** How close the board has to be to catch a line */
const SNAP_DISTANCE = 1.5;
/** A line with less than this left ahead is not worth catching */
const MIN_AHEAD = 0.3;
/** A line shorter than this goes nowhere, and sums with it come out as no number at all */
const SHORTEST = 0.01;
/** Headings within about 6 degrees of square to the line go the longer way */
const SQUARE = 0.1;
/** Lines whose ends touch, at no more than this angle, are ridden as one: the coping of a bowl */
const JOINED = 0.08;
const BEND = Math.cos(THREE.MathUtils.degToRad(25));

/** `ahead`: how far off a line begins, how far to the side, how crooked to it in radians, and how much higher or lower */
const AHEAD = 9, ASIDE = 2, CROOKED = 0.4, ABOVE = 1.4, BELOW = 0.4;

/** Finds the line to grind and moves along it. Speed, balance and popping off belong to the Skater */
export class GrindDetector {
  private grindables: GrindableObject[] = [];
  private target: GrindableObject | null = null;
  private progress = 0; // 0 to 1 from the line's start
  private way: 1 | -1 = 1;
  private snapCooldown = 0; // prevents an immediate catch after a grind ends
  private finished: GrindableObject | null = null; // left behind; F has to be let go before it catches again

  register(obj: GrindableObject): void {
    if (this.length(obj) > SHORTEST) this.grindables.push(obj);
  }

  clear(): void {
    this.grindables = [];
    this.target = null;
    this.snapCooldown = 0;
    this.finished = null;
  }

  get isGrinding(): boolean { return this.target !== null; }
  get grindProgress(): number { return this.progress; }

  /** The rider left the line (popped off, bailed, switched zone); it won't catch again until F is let go */
  release(): void {
    if (!this.target) return;
    this.finished = this.target;
    this.target = null;
    this.snapCooldown = 0.3;
  }

  /** Each frame, with the rider's feet (the board touches the line, not the body's centre) and whether F is held */
  update(feet: THREE.Vector3, held: boolean, delta: number, rider: GrindRider): GrindPoint | null {
    if (this.snapCooldown > 0) this.snapCooldown -= delta;
    if (!held) this.finished = null;

    if (this.target) {
      this.progress += (this.way * rider.speed * delta) / this.length(this.target);
      if ((this.way > 0 ? this.progress >= 1 : this.progress <= 0) && !this.carryOn()) { this.release(); return null; }
      if (!held) { this.target = null; return null; }
      return this.point();
    }

    if (!held || !rider.ready || this.snapCooldown > 0) return null;
    let closest = SNAP_DISTANCE;
    for (const obj of this.grindables) {
      if (obj === this.finished) continue;
      const t = this.closestT(feet, obj);
      const dist = this.at(obj, t).distanceTo(feet);
      if (dist >= closest) continue;
      const way = this.wayAlong(obj, t, rider.yaw);
      const ahead = (way > 0 ? 1 - t : t) * this.length(obj);
      if (ahead < MIN_AHEAD && !this.next(obj, way)) continue;
      closest = dist;
      this.target = obj;
      this.progress = t;
      this.way = way;
    }
    return this.target ? this.point() : null;
  }

  /** The closest line to a point, and which way it runs; null when none is that near */
  nearest(p: { x: number; y: number; z: number }, reach: number): { x: number; y: number; z: number; yaw: number } | null {
    let best: { x: number; y: number; z: number; yaw: number } | null = null, closest = reach;
    const from = new THREE.Vector3(p.x, p.y, p.z);
    for (const obj of this.grindables) {
      const at = this.at(obj, this.closestT(from, obj)), d = at.distanceTo(from);
      if (d >= closest) continue;
      closest = d;
      const { start, end } = obj.grindPath;
      best = { x: at.x, y: at.y, z: at.z, yaw: Math.atan2(end.x - start.x, end.z - start.z) };
    }
    return best;
  }

  /** The line a rider is making for, nearly in front and nearly straight: which way it runs, and how far aside it is, above 0 towards a growing yaw */
  ahead(feet: { x: number; y: number; z: number }, yaw: number): { yaw: number; aside: number } | null {
    const hx = Math.sin(yaw), hz = Math.cos(yaw);
    let best: { yaw: number; aside: number } | null = null, least = ASIDE;
    for (const { grindPath: { start, end } } of this.grindables) {
      const length = Math.hypot(end.x - start.x, end.z - start.z);
      if (length < 1) continue;
      const way = (end.x - start.x) * hx + (end.z - start.z) * hz < 0 ? -1 : 1, from = way > 0 ? start : end;
      const dx = (end.x - start.x) * way / length, dz = (end.z - start.z) * way / length;
      if (dx * hx + dz * hz < Math.cos(CROOKED)) continue;
      const px = from.x - feet.x, pz = from.z - feet.z, begins = px * dx + pz * dz, aside = px * dz - pz * dx;
      if (begins > AHEAD || begins + length < 1 || Math.abs(aside) >= least) continue;
      const t = Math.min(1, Math.max(0, -begins / length)), to = way > 0 ? end : start, up = from.y + (to.y - from.y) * t - feet.y;
      if (up > ABOVE || up < -BELOW) continue;
      least = Math.abs(aside);
      best = { yaw: Math.atan2(dx, dz), aside };
    }
    return best;
  }

  /** Past the end of a line: onto the one that begins there, if there is one */
  private carryOn(): boolean {
    const from = this.target!, on = this.next(from, this.way);
    if (!on) return false;
    const over = (this.way > 0 ? this.progress - 1 : -this.progress) * this.length(from);
    const t = Math.min(0.99, over / this.length(on.obj));
    this.target = on.obj;
    this.way = on.way;
    this.progress = on.way > 0 ? t : 1 - t;
    return true;
  }

  /** The line that begins where this one ends, and runs on much the same way */
  private next(from: GrindableObject, along: 1 | -1): { obj: GrindableObject; way: 1 | -1 } | null {
    const tip = along > 0 ? from.grindPath.end : from.grindPath.start, going = this.direction(from, along);
    for (const obj of this.grindables) {
      if (obj === from) continue;
      for (const way of [1, -1] as const) {
        const begin = way > 0 ? obj.grindPath.start : obj.grindPath.end;
        if (begin.distanceTo(tip) > JOINED || this.direction(obj, way).dot(going) < BEND) continue;
        return { obj, way };
      }
    }
    return null;
  }

  private direction(obj: GrindableObject, way: 1 | -1): THREE.Vector3 {
    return new THREE.Vector3().subVectors(obj.grindPath.end, obj.grindPath.start).normalize().multiplyScalar(way);
  }

  private wayAlong(obj: GrindableObject, t: number, yaw: number): 1 | -1 {
    const { start, end } = obj.grindPath;
    const dx = end.x - start.x, dz = end.z - start.z;
    const along = (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / (Math.hypot(dx, dz) || 1);
    if (Math.abs(along) < SQUARE) return t <= 0.5 ? 1 : -1;
    return along > 0 ? 1 : -1;
  }

  private point(): GrindPoint {
    const { start, end } = this.target!.grindPath;
    return {
      position: this.at(this.target!, this.progress),
      yaw: Math.atan2((end.x - start.x) * this.way, (end.z - start.z) * this.way),
    };
  }

  private length(obj: GrindableObject): number {
    return obj.grindPath.start.distanceTo(obj.grindPath.end);
  }

  private at(obj: GrindableObject, t: number): THREE.Vector3 {
    return new THREE.Vector3().lerpVectors(obj.grindPath.start, obj.grindPath.end, t);
  }

  private closestT(pos: THREE.Vector3, obj: GrindableObject): number {
    const ab = new THREE.Vector3().subVectors(obj.grindPath.end, obj.grindPath.start);
    const t = pos.clone().sub(obj.grindPath.start).dot(ab) / ab.dot(ab);
    return Math.max(0, Math.min(1, t));
  }
}
