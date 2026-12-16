import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import type { BailReason } from '../LandingJudge';
import { BODY_PROBE, STEP_HEIGHT, resolveWalls, sampleContact } from '../physicsRays';
import { SLOPE_GRAVITY } from '../slope';
import { bailDuration, getupDuration, pickFall, type FallId } from './falls';

export interface BailStart {
  feet: { x: number; y: number; z: number };
  /** Travel heading */
  yaw: number;
  /** For a wall, the speed before the hit */
  speed: number;
  reason: BailReason;
  side: 1 | -1;
  /** Surface tilt on the bail frame, signed as in Skater.slopePitch and slopeRoll */
  pitch: number;
  roll: number;
  /** Set when the bail starts off the ground: vertical speed, m/s */
  air?: { rise: number };
  /** Bailed out of a grind: the body goes off the rail on its fall side */
  offRail?: boolean;
}

/** What the model needs to draw the fall */
export interface BailView {
  fall: FallId;
  side: 1 | -1;
  fallT: number;
  /** Null until the get-up starts */
  getupT: number | null;
}

const MAX_STEP = 1 / 60;
const MAX_TIME = 4;
/** Share of the riding speed the body keeps, and the share a wall throws back */
const SLIDE_KEEP = 0.6;
const BOUNCE_KEEP = 0.32;
/** A wall throws a rider in the air back no faster than this: nothing slows them until they land */
const AIR_BOUNCE = 1.3;
/** Sideways speed that takes the body off a rail or a narrow ledge */
const OFF_RAIL = 2.2;
const FRICTION = 8;
/** Over this the body slides downhill, on lighter friction so gravity wins */
export const SLIDE_SLOPE = THREE.MathUtils.degToRad(10);
const SLOPE_FRICTION = 2;
const STILL = 0.5;
const TILT_RATE = 15;
const TOUCH = 0.02;

const _n = new THREE.Vector3();
const _g = new THREE.Vector3();

/** The rider's body through a bail: slides, bounces, drops, follows slopes, and decides when to get up */
export class BailBody {
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  roll = 0;
  grounded = false;

  private fall: FallId = 'stumble';
  private side: 1 | -1 = 1;
  private elapsed = 0;
  private fallTime = 1;
  private getupTime = 1;
  private getupAt: number | null = null;

  get view(): BailView {
    return {
      fall: this.fall, side: this.side,
      fallT: Math.min(this.elapsed / this.fallTime, 1),
      getupT: this.getupAt === null ? null : Math.min((this.elapsed - this.getupAt) / this.getupTime, 1),
    };
  }

  get done(): boolean { return this.getupAt !== null && this.elapsed - this.getupAt >= this.getupTime - 1e-6; }

  start(s: BailStart): void {
    this.position.set(s.feet.x, s.feet.y, s.feet.z);
    this.yaw = s.yaw;
    this.pitch = s.pitch;
    this.roll = s.roll;
    let along = s.speed * (s.reason === 'wall' ? -BOUNCE_KEEP : SLIDE_KEEP);
    if (s.air && s.reason === 'wall') along = Math.max(along, -AIR_BOUNCE);
    const level = along * Math.cos(s.pitch);
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    const aside = s.offRail ? OFF_RAIL * s.side : 0;
    this.velocity.set(fx * level + fz * aside, s.air ? s.air.rise : along * Math.sin(s.pitch), fz * level - fx * aside);
    this.grounded = false;
    this.fall = pickFall(s.reason, s.speed);
    this.side = s.side;
    this.elapsed = 0;
    this.getupAt = null;
    this.getupTime = getupDuration(s.speed);
    this.fallTime = bailDuration(s.reason, s.speed) - this.getupTime;
  }

  update(dt: number, world: CANNON.World): void {
    const steps = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-6));
    for (let i = 0; i < steps; i++) this.step(dt / steps, world);
  }

  private step(dt: number, world: CANNON.World): void {
    this.elapsed += dt;
    const p = this.position, v = this.velocity;
    const gettingUp = this.getupAt !== null;

    const here = this.surface(world);
    if (this.grounded) {
      const steep = here.slope > SLIDE_SLOPE;
      if (steep) v.add(_g.set(0, -SLOPE_GRAVITY * dt, 0));
      v.addScaledVector(here.normal, -v.dot(here.normal));
      const speed = v.length();
      if (speed > 0) v.multiplyScalar(Math.max(0, speed - (steep ? SLOPE_FRICTION : FRICTION) * dt) / speed);
    } else {
      v.y -= SLOPE_GRAVITY * dt;
    }
    if (gettingUp) { v.x = 0; v.z = 0; if (this.grounded) v.y = 0; }

    const wantX = v.x * dt, wantZ = v.z * dt;
    const [dx, dz] = resolveWalls(world, p.x, p.y, p.z, wantX, wantZ, BODY_PROBE);
    const wanted = Math.hypot(wantX, wantZ);
    if (wanted > 1e-6) {
      if (this.grounded) v.y *= Math.hypot(dx, dz) / wanted;
      v.x = dx / dt;
      v.z = dz / dt;
    }
    p.x += dx;
    p.z += dz;

    // Along a constant slope the velocity already follows the surface; what is left is a drop or a bend
    const there = this.surface(world);
    const y = p.y + v.y * dt;
    const stick = this.grounded && there.slope > SLIDE_SLOPE && y - there.y <= STEP_HEIGHT;
    this.grounded = y <= there.y + TOUCH || stick;
    p.y = this.grounded ? there.y : y;
    if (this.grounded) v.addScaledVector(there.normal, -v.dot(there.normal));

    const k = 1 - Math.exp(-TILT_RATE * dt);
    const level = gettingUp || !this.grounded;
    this.pitch += ((level ? 0 : there.pitch) - this.pitch) * k;
    this.roll += ((level ? 0 : there.roll) - this.roll) * k;

    if (gettingUp || this.elapsed < this.fallTime) return;
    const ready = this.grounded && there.slope <= SLIDE_SLOPE && v.length() < STILL;
    if (ready || this.elapsed >= MAX_TIME - this.getupTime) this.getupAt = this.elapsed;
  }

  /** The surface under the body; zone floors are level at 0 where the ray test misses them */
  private surface(world: CANNON.World): { y: number; pitch: number; roll: number; slope: number; normal: THREE.Vector3 } {
    const { x, y, z } = this.position;
    let c = sampleContact(world, x, z, this.yaw, y + 1);
    // A flat top more than a step up is a rail or a ledge over the body, not its ground, unless nothing lies below
    if (c && c.ny > 0.95 && c.y - y > STEP_HEIGHT) c = sampleContact(world, x, z, this.yaw, y + STEP_HEIGHT) ?? c;
    if (!c) return { y: 0, pitch: 0, roll: 0, slope: 0, normal: _n.set(0, 1, 0) };
    return { y: c.y, pitch: c.pitch, roll: c.roll, slope: Math.acos(Math.min(1, c.ny)), normal: _n.set(c.nx, c.ny, c.nz) };
  }
}
