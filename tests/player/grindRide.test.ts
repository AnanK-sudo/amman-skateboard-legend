import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Skater, type SkaterInput } from '@/player/Skater';
import { GrindDetector } from '@/player/GrindDetector';
import { RiderMode } from '@/player/RiderMode';
import { Board } from '@/player/board/Board';
import { Walker } from '@/player/Walker';
import { judgeLanding } from '@/player/LandingJudge';
import { Rail } from '@/world/objects/Rail';
import { Ledge } from '@/world/objects/Ledge';
import { CATALOG } from '@/world/assets/catalog.gen';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { placeAsset } from '@/world/assets/place';
import type { GrindPath } from '@/player/grindMerge';

const idle: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
const ride = { ...idle, forward: true };
const EAST = Math.PI / 2;

function flat(): CANNON.World {
  const w = new CANNON.World();
  const g = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  g.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  w.addBody(g);
  return w;
}

/** Things to grind, all along +X through the origin */
const OBSTACLES: Record<string, (w: CANNON.World) => GrindPath> = {
  rail: (w) => new Rail({ position: new THREE.Vector3(), length: 7, height: 0.6 }, w).grindPath,
  'low rail': (w) => new Rail({ position: new THREE.Vector3(), length: 7, height: 0.35 }, w).grindPath,
  'high rail': (w) => new Rail({ position: new THREE.Vector3(), length: 7, height: 0.8 }, w).grindPath,
  ledge: (w) => new Ledge({ position: new THREE.Vector3(), length: 7, height: 0.45, width: 0.6 }, w).grindPath,
  'kit barrier': (w) => barrier(w, 1),
};

function barrier(w: CANNON.World, scale: number): GrindPath {
  const ctx = new ZoneContext(new THREE.Scene(), w, { instance: (id) => (CATALOG[id] ? new THREE.Group() : null) });
  const placed = placeAsset(ctx, { id: 'urban-street/Jersey_barrier', x: 0, z: 0, scale })!;
  let path: GrindPath | null = null;
  placed.traverse((o) => { path ??= o.userData.grindPath ?? null; });
  return path!;
}

/** The grind part of main's update, frame by frame */
function session(obstacle: string | ((w: CANNON.World) => GrindPath), from: { x: number; feet: number; z: number }, yaw = EAST, speed = 8) {
  const w = flat();
  const path = (typeof obstacle === 'string' ? OBSTACLES[obstacle] : obstacle)(w);
  w.step(1 / 60);
  const skater = new Skater(w, { x: from.x, y: from.feet + 0.9, z: from.z });
  Object.assign(skater as unknown as { _yaw: number; _speed: number }, { _yaw: yaw, _speed: speed });
  const detector = new GrindDetector();
  detector.register({ grindPath: path });
  const frame = (f: boolean, input = ride) => {
    const was = detector.isGrinding;
    skater.update(1 / 60, input);
    if (was && skater.grindType === null) detector.release();
    const at = detector.update(skater.feet, f, 1 / 60, { yaw: skater.yaw, speed: skater.speed, ready: skater.readyToGrind });
    if (at) { if (was) skater.rideRail(at.position); else skater.startGrind('fifty_fifty', at); }
    else if (skater.grindType !== null) skater.leaveRail();
  };
  return { w, path, skater, detector, frame };
}

describe('riding a grind', () => {
  it.each(Object.keys(OBSTACLES))('keeps the feet on the top of the %s', (name) => {
    const { path, skater, detector, frame } = session(name, { x: -1, feet: 1, z: 0.3 });
    for (let i = 0; i < 12; i++) {
      frame(true);
      expect(detector.isGrinding).toBe(true);
      expect(skater.feet.y).toBeCloseTo(path.start.y);
      expect(skater.feet.z).toBeCloseTo(path.start.z);
    }
  });

  it.each([EAST, EAST + 0.5, 0])('lands on the rail once and does not keep falling, heading %f', (yaw) => {
    const { skater, frame } = session('rail', { x: -3, feet: 0.9, z: 0.3 }, yaw);
    let landings = 0;
    for (let i = 0; i < 40; i++) {
      frame(true);
      if (skater.consumeLanding()) landings++;
    }
    expect(landings).toBe(1);
    expect(skater.isGrounded).toBe(true);
    expect(skater.verticalSpeed).toBe(0);
  });

  it('does not push with W held: there is nothing beside a rail to push off', () => {
    const { skater, frame } = session('rail', { x: -3, feet: 0.9, z: 0 });
    for (let i = 0; i < 5; i++) frame(true);
    for (let i = 0; i < 30; i++) { frame(true); expect(skater.pushing).toBe(false); }
  });

  it('lands softly: the drop is measured to the rail, not to the floor', () => {
    const { skater, frame } = session('rail', { x: -3, feet: 1.4, z: 0 });
    let drop = -1;
    for (let i = 0; i < 20 && drop < 0; i++) { frame(true); drop = skater.consumeLanding()?.snapshot.dropHeight ?? -1; }
    expect(drop).toBeGreaterThanOrEqual(0);
    expect(drop).toBeLessThan(1);
  });
});

describe('the ride along a rail', () => {
  const long = (w: CANNON.World) => new Rail({ position: new THREE.Vector3(), length: 200, height: 0.6 }, w).grindPath;
  const speedAfter = (speed: number) => {
    const { skater, frame } = session(long, { x: 0, feet: 0.9, z: 0 }, EAST, speed);
    for (let i = 0; i < 30; i++) frame(true, idle);
    return skater.speed;
  };

  it('keeps the speed the rider came with, slowing gently, and never crawls', () => {
    expect(speedAfter(12)).toBeGreaterThan(10);
    expect(speedAfter(12)).toBeLessThan(12);
    expect(speedAfter(1)).toBeGreaterThan(3.2);
    expect(speedAfter(1)).toBeLessThanOrEqual(4);
  });

  it.each([1, -1])('travels the way the rider was heading (%i)', (way) => {
    const { skater, frame } = session('rail', { x: 0, feet: 0.9, z: 0.2 }, way * EAST + 0.3);
    for (let i = 0; i < 12; i++) frame(true);
    expect(skater.feet.x * way).toBeGreaterThan(1);
    expect(Math.sin(skater.yaw)).toBeCloseTo(way, 1);
  });

  it('has to be balanced: left alone it is lost, against the drift it is held', () => {
    const run = (balance: boolean) => {
      const { skater, frame } = session(long, { x: -95, feet: 0.9, z: 0 }, EAST, 4);
      for (let i = 0; i < 60 * 9; i++) {
        const b = balance ? skater.grindBalance ?? 0 : 0;
        frame(true, { ...idle, left: b > 0.1, right: b < -0.1 });
        if (skater.consumeGrindFail()) return i / 60;
      }
      return null;
    };
    expect(run(false)).not.toBeNull();
    expect(run(false)!).toBeGreaterThan(1.5);
    expect(run(true)).toBeNull();
  });

  it('ignores an A or D still held from choosing the grind', () => {
    const { skater, frame } = session(long, { x: 0, feet: 0.9, z: 0 });
    for (let i = 0; i < 45; i++) frame(true, { ...idle, left: true });
    expect(Math.abs(skater.grindBalance!)).toBeLessThan(0.6);
    frame(true, idle);
    for (let i = 0; i < 45; i++) frame(true, { ...idle, left: true });
    expect(skater.grindBalance!).toBeLessThan(-0.5);
  });
});

describe('popping off a rail with F still held', () => {
  it.each(['rail', 'ledge', 'kit barrier'])('ollies off the %s and lands clean', (name) => {
    const { skater, detector, frame } = session(name, { x: name === 'kit barrier' ? -1.1 : -3, feet: 1.2, z: 0 }, EAST, 5);
    for (let i = 0; i < 6; i++) frame(true, idle);
    skater.consumeLanding();
    for (let i = 0; i < 8; i++) frame(true, { ...idle, ollieHeld: true });
    const y = skater.feet.y;
    frame(true, idle);
    expect(skater.isAirborne).toBe(true);
    expect(skater.grindType).toBeNull();
    expect(detector.isGrinding).toBe(false);
    let peak = 0;
    for (let i = 0; i < 90 && !skater.isGrounded; i++) { frame(true, idle); peak = Math.max(peak, skater.feet.y - y); }
    expect(peak).toBeGreaterThan(0.6);
    expect(detector.isGrinding).toBe(false);
    expect(judgeLanding(skater.consumeLanding()!.snapshot)).toEqual({ clean: true });
  });

  it('flips off with J', () => {
    const { skater, frame } = session('rail', { x: -3, feet: 1.2, z: 0 }, EAST, 5);
    for (let i = 0; i < 6; i++) frame(true, idle);
    for (let i = 0; i < 15; i++) frame(true, { ...idle, flipHeld: 'heelflip' });
    frame(true, idle);
    expect(skater.isAirborne).toBe(true);
    expect(skater.trick).toBe('heelflip');
  });

  it('hops to the side being held', () => {
    for (const side of [1, -1]) {
      const { skater, frame } = session('rail', { x: -3, feet: 1.2, z: 0 }, EAST, 5);
      for (let i = 0; i < 6; i++) frame(true, idle);
      frame(true, { ...idle, ollieHeld: true });
      // Heading east, the rider's right is +z
      for (let i = 0; i < 10; i++) frame(true, { ...idle, right: side > 0, left: side < 0 });
      expect(skater.feet.z * side).toBeGreaterThan(0.1);
    }
  });
});

describe('catching a rail in the middle of a trick', () => {
  it('waits for the flip to finish instead of bailing', () => {
    const { skater, detector, frame } = session('high rail', { x: -3.4, feet: 1.5, z: 0 }, EAST, 5);
    skater.startFlip('kickflip');
    frame(true, idle);
    expect(detector.isGrinding).toBe(false);
    for (let i = 0; i < 60 && !detector.isGrinding; i++) frame(true, idle);
    expect(detector.isGrinding).toBe(true);
    const landing = skater.consumeLanding()!;
    expect(judgeLanding(landing.snapshot)).toEqual({ clean: true });
    expect(landing.airTricks).toEqual(['kickflip']);
    expect(skater.consumeStarted()).toEqual(['fifty_fifty']);
  });
});

describe('snapping to a grind line', () => {
  it('reaches a rail from the top of an ollie over it', () => {
    const { detector, frame } = session('rail', { x: -2, feet: 1.6, z: 0.3 });
    frame(true);
    expect(detector.isGrinding).toBe(true);
  });

  it('reaches every rail height from the ground beside it', () => {
    for (const name of Object.keys(OBSTACLES).filter((n) => n.includes('rail'))) {
      const { detector, frame } = session(name, { x: -2, feet: 0, z: 0.6 });
      frame(true);
      expect(detector.isGrinding).toBe(true);
    }
  });

  it('does not pull a rider on the ground up onto a line 2 m overhead', () => {
    const { detector, frame, path } = session((w) => barrier(w, 2), { x: -2, feet: 0, z: 1 });
    expect(path.start.y).toBeGreaterThan(2);
    frame(true);
    expect(detector.isGrinding).toBe(false);
  });
});

describe('leaving a grind', () => {
  it.each([EAST, EAST + 0.4, EAST - 0.4, -EAST])('letting go on a rail drops off beside it, heading %f', (yaw) => {
    // Far enough from the end the rider is heading for
    const { skater, frame } = session('rail', { x: -2 * Math.sign(Math.sin(yaw)), feet: 0.9, z: 0 }, yaw);
    for (let i = 0; i < 20; i++) frame(true);
    skater.consumeLanding();
    let last = skater.feet.y, frames = 0;
    for (; frames < 60 && !(skater.isGrounded && skater.feet.y < 0.01); frames++) {
      frame(false);
      // A fall, not a jump down to the floor
      expect(last - skater.feet.y).toBeLessThan(0.15);
      last = skater.feet.y;
      expect(skater.consumeWallHit()).toBeNull();
    }
    expect(skater.feet.y).toBeCloseTo(0);
    expect(frames).toBeGreaterThan(8);
    expect(Math.abs(skater.feet.z)).toBeGreaterThan(0.2);
    expect(judgeLanding(skater.consumeLanding()!.snapshot)).toEqual({ clean: true });
    // Rolls on straight afterwards
    const z = skater.feet.z;
    for (let i = 0; i < 10; i++) frame(false, idle);
    if (Math.abs(Math.cos(yaw)) < 1e-6) expect(skater.feet.z).toBeCloseTo(z);
  });

  it('runs off the end of a rail and lands on the ground', () => {
    const { skater, detector, frame } = session('rail', { x: 1, feet: 0.9, z: 0 });
    for (let i = 0; i < 90; i++) frame(true);
    expect(detector.isGrinding).toBe(false);
    expect(skater.feet.x).toBeGreaterThan(3.5);
    expect(skater.feet.y).toBeCloseTo(0);
    expect(skater.isGrounded).toBe(true);
  });

  it('letting go on a ledge rides along the top of it', () => {
    const { skater, frame, path } = session('ledge', { x: -3, feet: 0.9, z: 0 });
    for (let i = 0; i < 20; i++) frame(true);
    for (let i = 0; i < 10; i++) frame(false);
    expect(skater.feet.y).toBeCloseTo(path.start.y);
    expect(skater.isGrounded).toBe(true);
  });
});

describe('bailing out of a grind', () => {
  it.each(Object.keys(OBSTACLES).flatMap((n) => [[n, 0.1], [n, 0.9]] as const))('off the %s it ends on the ground beside it (%f)', (name, r) => {
    const { w, skater, frame, path } = session(name, { x: -1.1, feet: path0(name) + 0.3, z: 0 });
    const mode = new RiderMode(skater, new Board(), new Walker(), () => r);
    for (let i = 0; i < 12; i++) frame(true);
    mode.bail('unfinished');
    expect(mode.riderFeet.y).toBeCloseTo(path.start.y);
    expect(mode.board.position.y).toBeCloseTo(path.start.y);
    const walk = { walk: { forward: false, back: false, left: false, right: false, jog: false }, mount: false };
    for (let i = 0; i < 300 && mode.mode === 'bailing'; i++) mode.update(1 / 60, walk, 0, w);
    expect(mode.mode).toBe('walking');
    expect(mode.walker.position.y).toBeCloseTo(0);
    expect(Math.abs(mode.walker.position.z)).toBeGreaterThan(0.2);
  });
});

function path0(name: string): number { return OBSTACLES[name](new CANNON.World()).start.y; }
