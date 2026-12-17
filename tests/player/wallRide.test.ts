import { describe, it, expect } from 'vitest';
import * as CANNON from 'cannon-es';
import { Skater, type SkaterInput } from '@/player/Skater';

const IDLE: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
const DT = 1 / 60;

/** A 40 m wall along z with its face at x = 0, the rider at x on either side of it */
function beside(x: number, yaw: number, height = 4) {
  const world = new CANNON.World();
  const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  world.addBody(ground);
  const wall = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(0.5, height / 2, 20)) });
  wall.position.set(x > 0 ? -0.5 : 0.5, height / 2, 0);
  wall.aabbNeedsUpdate = true;
  world.addBody(wall);
  const skater = new Skater(world, { x, y: 0.9, z: 0 });
  skater.reset({ x, y: 0, z: 0 }, yaw);
  return skater;
}

/** Pushes up to speed, ollies, holds F; returns what happened */
function ride(skater: Skater, after: (s: Skater, wallFrames: number) => Partial<SkaterInput> = () => ({})) {
  const started: string[] = [];
  let frames = 0, travelled = 0, lean = 0, along = 0, turn = 0;
  // Up to speed straight along the wall (a reset would stop it), then steered at it
  const aim = skater.yaw, dir = Math.cos(aim) > 0 ? 1 : -1, x0 = skater.feet.x;
  skater.reset({ x: x0, y: 0, z: -dir * 12 }, dir > 0 ? 0 : Math.PI);
  for (let i = 0; i < 60; i++) skater.update(DT, { ...IDLE, forward: true });
  const off = () => Math.atan2(Math.sin(aim - skater.yaw), Math.cos(aim - skater.yaw));
  for (let i = 0; i < 60 && Math.abs(off()) > 0.04; i++) skater.update(DT, { ...IDLE, forward: true, left: off() > 0, right: off() < 0 });
  for (let i = 0; i < 20; i++) skater.update(DT, { ...IDLE, forward: true, ollieHeld: true });
  let landed = false;
  for (let i = 0; i < 240 && !landed; i++) {
    const z = skater.feet.z;
    skater.update(DT, { ...IDLE, wallHeld: true, ...after(skater, frames) });
    started.push(...skater.consumeStarted());
    if (skater.wallRiding) {
      frames++;
      travelled += Math.abs(skater.feet.z - z);
      lean = skater.slopeRoll;
      along = Math.abs(Math.cos(skater.yaw));
      turn = Math.cos(skater.yaw - (dir > 0 ? 0 : Math.PI));
    }
    landed = i > 5 && skater.isGrounded;
  }
  return { started, frames, travelled, lean, along, turn, landed };
}

describe('wall rides', () => {
  // The wall on the right and on the left, riding either way
  for (const [x, yaw] of [[1, -0.3], [-1, 0.3], [1, Math.PI + 0.3], [-1, Math.PI - 0.3]] as const) {
    it(`rides on along the wall, leaning off it, from x ${x} heading ${yaw.toFixed(1)}`, () => {
      const skater = beside(x, yaw);
      const r = ride(skater);
      expect(r.started).toEqual(['wallride']);
      expect(r.frames).toBeGreaterThan(20);
      expect(r.travelled).toBeGreaterThan(1);
      expect(r.along).toBeCloseTo(1, 2);
      expect(r.turn).toBeCloseTo(1, 2); // never turned round
      const right = -Math.cos(skater.yaw) * -x > 0; // the wall is on the rider's right
      expect(Math.sign(r.lean)).toBe(right ? -1 : 1);
      expect(Math.abs(r.lean)).toBeGreaterThan(0.6);
      expect(r.landed).toBe(true);
      expect(Math.sign(skater.feet.x)).toBe(Math.sign(x)); // never through it
      expect(skater.wallRiding).toBe(false);
    });
  }

  it('jumps off it with Space, up and away', () => {
    const skater = beside(1, -0.3);
    let top = 0, atJump = 0;
    ride(skater, (s, frames) => {
      if (frames === 8) atJump = s.feet.y;
      if (frames >= 8) top = Math.max(top, s.feet.y);
      return { ollieHeld: frames >= 8 };
    });
    expect(top).toBeGreaterThan(atJump + 0.3);
    expect(skater.feet.x).toBeGreaterThan(1);
  });

  it('needs a wall taller than a ledge, and F', () => {
    expect(ride(beside(1, -0.3, 0.7)).started).toEqual([]);
    expect(ride(beside(1, -0.3), () => ({ wallHeld: false })).started).toEqual([]);
  });
});
