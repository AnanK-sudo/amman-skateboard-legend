import type * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { Box } from 'cannon-es';
import type { StreetLoop } from './StreetLoop';

export interface Vehicle {
  mesh: THREE.Object3D;
  /** Upright boxes in the vehicle's own space, built standing at the origin and facing +Z */
  bodies: CANNON.Body[];
  /** Back and front, along its length */
  axles: [number, number];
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
}

export interface Point { x: number; y: number; z: number }
export interface Honk { x: number; z: number; pitch: number }
/** A vehicle ran into someone: how fast it was going, and whether its nose did it */
export interface Knock { speed: number; nose: boolean }

const PULL_AWAY = 1.8;
const BRAKE = 2.2;
/** For somebody in the road */
const BRAKE_HARD = 7;
/** All the brakes have */
const BRAKE_MOST = 9;
const CORNER_SPEED = 4;
/** Left between bumpers, and between a bumper and somebody in the road */
const GAP = 2.2;
const CLEAR = 1.6;
/** Somebody this far outside the width of a vehicle is not in its way */
const SIDE_CLEAR = 0.7;
const LOOK_STEP = 0.6;
const PATIENCE = 1.2;
const HONK_EVERY = 3.5;
const HONKS = 3;

interface Car extends Driver {
  s: number;
  speed: number;
  waiting: number;
  /** The stop it has just left */
  served: number;
  /** Seconds held up by somebody, and the times it has honked at them */
  heldUp: number;
  honked: number;
  local: { x: number; y: number; z: number }[];
  half: number; back: number; front: number; top: number;
  x: number; z: number; yaw: number;
}

/** The fastest that still stops within d metres */
const within = (d: number, brake: number): number => Math.sqrt(2 * brake * Math.max(0, d));

/** Vehicles going round a loop one behind the other. They stop at their stops, for each other and for whoever is in the road */
export class Traffic {
  private readonly cars: Car[];
  private honks: Honk[] = [];

  constructor(private readonly loop: StreetLoop, drivers: Driver[]) {
    this.cars = drivers.map((d) => {
      const boxes = d.vehicle.bodies.map((b) => ({ at: b.position, e: (b.shapes[0] as Box).halfExtents }));
      return {
        ...d, s: loop.wrap(d.start), speed: 0, waiting: 0, served: -1, heldUp: 0, honked: 0,
        local: boxes.map(({ at }) => ({ x: at.x, y: at.y, z: at.z })),
        half: Math.max(...boxes.map(({ e }) => e.x)),
        back: Math.min(...boxes.map(({ at, e }) => at.z - e.z)), front: Math.max(...boxes.map(({ at, e }) => at.z + e.z)),
        top: Math.max(...boxes.map(({ at, e }) => at.y + e.y)),
        x: 0, z: 0, yaw: 0,
      };
    });
    for (const c of this.cars) this.place(c);
  }

  /** inTheWay: everybody the vehicles have to look out for */
  update(dt: number, inTheWay: readonly Point[]): void {
    const step = Math.min(dt, 0.1);
    for (const c of this.cars) {
      const held = this.roomBefore(c, inTheWay);
      const limit = Math.min(this.roadLimit(c), this.stopLimit(c, step), within(held - CLEAR, BRAKE_HARD));
      // No faster than its brakes: somebody right under the nose gets hit
      c.speed = Math.max(0, c.speed - BRAKE_MOST * step, Math.min(c.speed + PULL_AWAY * step, limit));
      c.s = this.loop.wrap(c.s + c.speed * step);
      this.place(c);
      this.complain(c, held < CLEAR + 0.5 && c.speed < 0.3, step);
    }
  }

  /** Honks since the last call */
  consumeHonks(): Honk[] { const h = this.honks; this.honks = []; return h; }

  /** Moves someone out of any vehicle that has driven into them. feetY: people standing on a roof are left there */
  push(p: { x: number; z: number }, feetY: number, radius: number): Knock | null {
    for (const c of this.cars) {
      if (feetY > c.top - 0.1) continue;
      const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z;
      // In the vehicle's own space: across it, and along it
      const across = dx * cos - dz * sin, along = dx * sin + dz * cos;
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

  get vehicles(): readonly { vehicle: Vehicle; s: number; speed: number; x: number; z: number; yaw: number; half: number; back: number; front: number }[] { return this.cars; }

  private roadLimit(c: Car): number {
    const corner = Math.sqrt(CORNER_SPEED ** 2 + 2 * BRAKE * this.loop.toCorner(c.s + c.vehicle.axles[1]));
    // Still in the corner until the back wheels are out of it
    const leaving = this.loop.toCorner(c.s + c.vehicle.axles[0]) === 0 ? CORNER_SPEED : Infinity;
    let ahead = Infinity;
    for (const o of this.cars) if (o !== c) ahead = Math.min(ahead, this.loop.wrap(o.s + o.back - c.s - c.front));
    return Math.min(c.cruise, corner, leaving, within(ahead - GAP, BRAKE));
  }

  private stopLimit(c: Car, dt: number): number {
    if (c.waiting > 0) { c.waiting -= dt; return c.waiting > 0 ? 0 : Infinity; }
    let limit = Infinity;
    c.stops.forEach((stop, i) => {
      const left = this.loop.wrap(stop - c.s);
      if (i === c.served) { if (left < this.loop.length - 10 && left > 10) c.served = -1; return; }
      if (left < 0.12) { c.waiting = c.dwell; c.served = i; limit = 0; }
      else limit = Math.min(limit, within(left, BRAKE));
    });
    return limit;
  }

  /** Metres of free road in front of the bumper, as far as it needs to look */
  private roomBefore(c: Car, people: readonly Point[]): number {
    const look = c.speed ** 2 / (2 * BRAKE_HARD) + CLEAR + 2;
    let room = Infinity;
    for (const p of people) {
      if (p.y > c.top - 0.1 || Math.hypot(p.x - c.x, p.z - c.z) > c.front + look + 3) continue;
      for (let d = 0; d <= look && d < room; d += LOOK_STEP) {
        const at = this.loop.at(c.s + c.front + d);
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
    this.honks.push({ x: c.x, z: c.z, pitch: c.horn });
  }

  /** Both axles on the line, so the body cuts the corner as a real one does */
  private place(c: Car): void {
    const [back, front] = c.vehicle.axles;
    const a = this.loop.at(c.s + front), b = this.loop.at(c.s + back);
    c.yaw = Math.atan2(a.x - b.x, a.z - b.z);
    const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
    c.x = a.x - sin * front;
    c.z = a.z - cos * front;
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
