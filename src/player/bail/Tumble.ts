import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { groundHit } from '../physicsRays';
import { SLOPE_GRAVITY } from '../slope';

/** The body as 13 weighted points. Left and right alternate after the head */
export const POINTS = [
  'Head', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg',
  'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot',
] as const;
export type Point = typeof POINTS[number];
const at = (p: Point): number => POINTS.indexOf(p);

/** How far each point stays off a surface, metres */
const SIZE: Record<Point, number> = {
  Head: 0.1, LeftArm: 0.09, RightArm: 0.09, LeftUpLeg: 0.1, RightUpLeg: 0.1,
  LeftForeArm: 0.05, RightForeArm: 0.05, LeftHand: 0.04, RightHand: 0.04, LeftLeg: 0.06, RightLeg: 0.06, LeftFoot: 0.05, RightFoot: 0.05,
};
/** The trunk is the first five; limbs are lighter and follow it */
const TRUNK = 5;
const TRUNK_SHARE = 0.25, LIMB_SHARE = 1;

const limb = (s: 'Left' | 'Right'): [Point, Point][] => [[`${s}Arm`, `${s}ForeArm`], [`${s}ForeArm`, `${s}Hand`], [`${s}UpLeg`, `${s}Leg`], [`${s}Leg`, `${s}Foot`]];
const BONES = [...limb('Left'), ...limb('Right')].map(([a, b]) => [at(a), at(b)] as const);
const STICKS: (readonly [number, number])[] = [...BONES];
for (let a = 0; a < TRUNK; a++) for (let b = a + 1; b < TRUNK; b++) STICKS.push([a, b]);
/** What can be caught on a thing between its ends: each limb, and the trunk down either side */
const SPANS = [...BONES, [at('LeftUpLeg'), at('LeftArm')], [at('RightUpLeg'), at('RightArm')], [at('LeftArm'), 0]] as const;

const STEP = 1 / 60;
const ROUNDS = 6;
/** How hard the rider works to fall the way they mean to, as a spring's pace in radians a second: limp, and getting up */
const LIMP = { trunk: 11, limb: 8 }, FIRM = 24;
const DAMPING = 0.55;
/** How fast scraping along a surface slows a point, and the speed thrown back off it */
const SCRAPE = 9, BOUNCE = 0.2;
/** Looks for ground from this far above a point, so a step it has sunk into lifts it out */
const ABOVE = 0.25;
/** Most a caught limb is moved in one step: it slides off, it does not jump */
const FREE = 0.04;
/** Further than this from the meant pose something is stuck: let it through */
const LOST = 1.1;
const FASTEST = 25;

const _from = new CANNON.Vec3(), _to = new CANNON.Vec3();
const _d = new THREE.Vector3();
const _hit = new CANNON.RaycastResult();
const RAY = { collisionFilterGroup: 1, collisionFilterMask: 1, skipBackfaces: true };

export interface Touch { normal: THREE.Vector3; /** Height of the surface along its normal */ height: number }

/**
 * Gives a fall weight and lets it hit things. The authored fall says where the rider means each part of the body to be;
 * the points are pulled there, but carry their own speed and stop at whatever is really in the way.
 */
export class Tumble {
  readonly points = POINTS.map(() => new THREE.Vector3());
  readonly velocity = POINTS.map(() => new THREE.Vector3());
  /** The surface each point last met, null when it is clear of everything */
  readonly touch: (Touch | null)[] = POINTS.map(() => null);
  private readonly before = POINTS.map(() => new THREE.Vector3());
  private readonly meant = POINTS.map(() => new THREE.Vector3());
  private readonly last = POINTS.map(() => new THREE.Vector3());
  private readonly pace = POINTS.map(() => new THREE.Vector3());

  start(from: readonly THREE.Vector3[], velocity: THREE.Vector3): void {
    this.points.forEach((p, i) => {
      p.copy(from[i]);
      this.last[i].copy(from[i]);
      this.velocity[i].copy(velocity);
      this.touch[i] = null;
    });
  }

  /** `meant`: where the authored fall has the points now. `effort` 0 is limp, 1 is getting up */
  update(dt: number, meant: readonly THREE.Vector3[], effort: number, world: CANNON.World): void {
    if (dt <= 0) return;
    const steps = Math.min(Math.ceil(dt / STEP - 1e-6), 6), h = Math.min(dt / steps, STEP);
    // What the meant pose does in between is taken as even
    this.pace.forEach((v, i) => v.subVectors(meant[i], this.last[i]).divideScalar(steps * h).clampLength(0, FASTEST));
    for (let s = 1; s <= steps; s++) {
      for (let i = 0; i < meant.length; i++) this.meant[i].lerpVectors(this.last[i], meant[i], s / steps);
      this.step(h, effort, world);
    }
    this.last.forEach((l, i) => l.copy(meant[i]));
  }

  private step(h: number, effort: number, world: CANNON.World): void {
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i], v = this.velocity[i], m = this.meant[i];
      const limp = i < TRUNK ? LIMP.trunk : LIMP.limb, rate = limp + (FIRM - limp) * effort;
      // Pulled to the meant place and the meant speed, like a muscle
      // The damping is taken implicitly so that no frame rate or effort can make it ring
      const drag = 2 * DAMPING * rate * h;
      v.addScaledVector(this.pace[i], drag).addScaledVector(_d.subVectors(m, p), rate * rate * h);
      v.y -= SLOPE_GRAVITY * h * (1 - effort);
      v.divideScalar(1 + drag);
      v.clampLength(0, FASTEST);
      this.before[i].copy(p);
      p.addScaledVector(v, h);
      this.touch[i] = null;
    }
    for (let r = 0; r < ROUNDS; r++) this.holdTogether();
    for (const [a, b] of SPANS) this.catchSpan(a, b, world);
    for (let i = 0; i < this.points.length; i++) this.keepOut(i, world);
    this.holdTogether();

    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i], v = this.velocity[i], t = this.touch[i];
      if (p.distanceToSquared(this.meant[i]) > LOST * LOST) {
        p.copy(this.meant[i]);
        v.set(0, 0, 0);
        continue;
      }
      const into = t ? v.dot(t.normal) : 0;
      v.subVectors(p, this.before[i]).divideScalar(h);
      if (!t) continue;
      v.addScaledVector(t.normal, -v.dot(t.normal)).multiplyScalar(Math.exp(-SCRAPE * h));
      if (into < -1) v.addScaledVector(t.normal, -into * BOUNCE);
    }
  }

  /** Bones keep their length; the trunk keeps the shape the meant pose bends it to */
  private holdTogether(): void {
    for (const [a, b] of STICKS) {
      const p = this.points[a], q = this.points[b];
      const long = this.meant[a].distanceTo(this.meant[b]);
      _d.subVectors(q, p);
      const now = _d.length();
      if (now < 1e-6) continue;
      const wa = a < TRUNK ? TRUNK_SHARE : LIMB_SHARE, wb = b < TRUNK ? TRUNK_SHARE : LIMB_SHARE;
      _d.multiplyScalar((now - long) / now / (wa + wb));
      p.addScaledVector(_d, wa);
      q.addScaledVector(_d, -wb);
    }
  }

  /** Stops a point at the face it was about to go through, and lifts it out of ground it has sunk into */
  private keepOut(i: number, world: CANNON.World): void {
    const p = this.points[i], from = this.before[i], size = SIZE[POINTS[i]];
    _d.subVectors(p, from);
    const far = _d.length();
    if (far > 1e-5) {
      _d.multiplyScalar((far + size) / far).add(from);
      if (this.cast(world, from, _d)) this.pushOut(i, size, far + size);
    }
    _from.set(p.x, p.y + ABOVE, p.z);
    _to.set(p.x, p.y - size, p.z);
    _hit.reset();
    world.raycastClosest(_from, _to, RAY, _hit);
    if (_hit.hasHit && _hit.hitNormalWorld.y > 0.1) this.pushOut(i, size, ABOVE + size);
    // Zone floors are level at 0 where there is nothing to hit, as for the rest of the game
    else if (!_hit.hasHit && p.y < size && groundHit(world, p.x, p.z, p.y + ABOVE) === null) {
      p.y = size;
      this.touch[i] = { normal: new THREE.Vector3(0, 1, 0), height: 0 };
    }
  }

  /** Something between the two ends, such as a rail or a wall: the far end is on the wrong side of it */
  private catchSpan(a: number, b: number, world: CANNON.World): void {
    if (this.cast(world, this.points[a], this.points[b])) this.pushOut(b, SIZE[POINTS[b]], FREE);
  }

  private cast(world: CANNON.World, from: THREE.Vector3, to: THREE.Vector3): boolean {
    _from.set(from.x, from.y, from.z);
    _to.set(to.x, to.y, to.z);
    _hit.reset();
    world.raycastClosest(_from, _to, RAY, _hit);
    return _hit.hasHit;
  }

  private pushOut(i: number, size: number, most: number): void {
    const n = _hit.hitNormalWorld, h = _hit.hitPointWorld, p = this.points[i];
    const height = h.x * n.x + h.y * n.y + h.z * n.z;
    const deep = height + size - (p.x * n.x + p.y * n.y + p.z * n.z);
    if (deep <= 0) return;
    const by = Math.min(deep, most);
    p.x += n.x * by;
    p.y += n.y * by;
    p.z += n.z * by;
    this.touch[i] = { normal: new THREE.Vector3(n.x, n.y, n.z), height };
  }
}
