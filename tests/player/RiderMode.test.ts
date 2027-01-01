import { describe, it, expect } from 'vitest';
import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { RiderMode, type ModeInput } from '@/player/RiderMode';
import { Skater, type SkaterInput } from '@/player/Skater';
import { Board } from '@/player/board/Board';
import { Walker } from '@/player/Walker';
import { NEUTRAL, tuningOf, type RiderTuning } from '@/player/riderStats';

function world(): CANNON.World {
  const w = new CANNON.World();
  const g = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  g.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  w.addBody(g);
  return w;
}
const ride: SkaterInput = { forward: true, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
const idle: ModeInput = { walk: { forward: false, back: false, left: false, right: false, jog: false }, mount: false };

function setup() {
  const w = world();
  const skater = new Skater(w, { x: 0, y: 0.9, z: 0 });
  const mode = new RiderMode(skater, new Board(), new Walker(), () => 0.5);
  for (let i = 0; i < 90; i++) { w.step(1 / 60); skater.update(1 / 60, ride); }
  return { w, skater, mode };
}
function step(mode: RiderMode, w: CANNON.World, seconds: number, input: Partial<ModeInput> = {}, cameraYaw = 0): void {
  for (let t = 0; t < seconds; t += 1 / 60) { w.step(1 / 60); mode.update(1 / 60, { ...idle, ...input }, cameraYaw, w); }
}

describe('RiderMode', () => {
  it('can start over already rolling, for another go after a fall', () => {
    const { mode, skater } = setup();
    mode.bail('grab');
    mode.resetToSpawn({ x: 0, y: 0, z: 0 }, 0, 7);
    expect(mode.mode).toBe('riding');
    expect(skater.speed).toBe(7);
    mode.resetToSpawn({ x: 0, y: 0, z: 0 }, 0);
    expect(skater.speed).toBe(0);
  });

  it('bails: rider and board separate, the board slides on ahead', () => {
    const { w, skater, mode } = setup();
    const at = skater.position.clone();
    mode.bail('unfinished');
    expect(mode.mode).toBe('bailing');
    step(mode, w, 1);
    expect(mode.board.position.distanceTo(new THREE.Vector3(at.x, 0, at.z))).toBeGreaterThan(2);
    expect(mode.riderFeet.distanceTo(new THREE.Vector3(at.x, 0, at.z))).toBeLessThan(2.2);
  });

  it('gets up and walks after the fall, then hops back on by walking up to the board', () => {
    const { w, mode, skater } = setup();
    mode.bail('crooked');
    step(mode, w, 2.3);
    expect(mode.mode).toBe('walking');
    step(mode, w, 10); // let the board settle
    expect(mode.canMount).toBe(false);
    // Walk straight at the board: put the camera behind the walker relative to the board
    for (let i = 0; i < 1200 && mode.mode === 'walking'; i++) {
      const toBoard = mode.board.position.clone().sub(mode.walker.position);
      const cameraYaw = Math.atan2(-toBoard.x, -toBoard.z);
      step(mode, w, 1 / 60, { walk: { ...idle.walk, forward: true, jog: true } }, cameraYaw);
    }
    expect(mode.mode).toBe('mounting');
    step(mode, w, 0.6);
    expect(mode.mode).toBe('riding');
    expect(skater.speed).toBe(0);
    expect(skater.position.distanceTo(mode.board.position.clone().setY(0.9))).toBeLessThan(0.1);
  });

  it('stays on foot beside the board until E is pressed, and when walking away from it', () => {
    const { w, mode } = setup();
    mode.bail('crooked');
    step(mode, w, 2.3);
    const beside = () => mode.board.placeAt(mode.walker.position.clone().add(new THREE.Vector3(0, 0, 0.8)), 0, w);
    beside();
    step(mode, w, 1);
    expect([mode.mode, mode.canMount]).toEqual(['walking', true]);
    // Camera on the far side of the board: forward is away from it
    step(mode, w, 1, { walk: { ...idle.walk, forward: true } }, 0);
    expect(mode.walker.position.z).toBeLessThan(mode.board.position.z - 1);
    expect(mode.mode).toBe('walking');
    beside();
    step(mode, w, 1 / 60, { mount: true });
    expect(mode.mode).toBe('mounting');
  });

  it('takes the board off a ledge, too high to step on but not to reach', () => {
    const { w, mode, skater } = setup();
    mode.bail('crooked');
    step(mode, w, 2.3);
    const at = mode.walker.position;
    const ledge = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(1, 0.5, 0.5)), position: new CANNON.Vec3(at.x, 0.5, at.z + 1) });
    w.addBody(ledge);
    mode.board.placeAt(new THREE.Vector3(at.x, 1, at.z + 0.8), 0, w);
    step(mode, w, 4);
    expect(mode.canMount).toBe(true);
    step(mode, w, 1 / 60, { mount: true });
    step(mode, w, 0.6);
    expect(mode.mode).toBe('riding');
    expect(skater.feet.y).toBeCloseTo(1);
  });

  it('ignores E when far from the board, and while riding', () => {
    const { w, mode } = setup();
    step(mode, w, 0.1, { mount: true });
    expect(mode.mode).toBe('riding');
    mode.bail('wall');
    step(mode, w, 2.3);
    step(mode, w, 0.1, { mount: true });
    expect(mode.mode).toBe('walking');
  });

  it('respawns the board beside the walker when it is lost', () => {
    const { w, mode } = setup();
    mode.bail('drop');
    step(mode, w, 2.3);
    mode.board.launch(new THREE.Vector3(0, -20, 0), new THREE.Vector3(), 0, 0, false);
    step(mode, w, 3.2);
    expect(mode.board.position.distanceTo(mode.walker.position)).toBeLessThan(1.3);
    expect(mode.canMount).toBe(true);
  });

  it('puts rider and board back at the spawn on a zone switch', () => {
    const { w, mode, skater } = setup();
    mode.bail('manual');
    step(mode, w, 2);
    mode.resetToSpawn({ x: 3, y: 0, z: 4 }, Math.PI);
    expect(mode.mode).toBe('riding');
    expect(skater.position.x).toBe(3);
  });

  it('throws the body back off a wall with the speed before the hit', () => {
    const { w, skater, mode } = setup();
    (skater as unknown as { _speed: number })._speed = 1;
    const at = skater.position.clone(), yaw = skater.yaw;
    mode.bail('wall', 12);
    step(mode, w, 2.3);
    const along = (mode.riderFeet.x - at.x) * Math.sin(yaw) + (mode.riderFeet.z - at.z) * Math.cos(yaw);
    expect(along).toBeLessThan(-0.5);
    expect(along).toBeGreaterThan(-1.5);
  });

  it('walks off from exactly where the get-up ended', () => {
    const { w, mode } = setup();
    mode.bail('manual');
    let feet = new THREE.Vector3(), yaw = 0;
    for (let i = 0; i < 300 && mode.mode === 'bailing'; i++) {
      feet = mode.pose().feet.clone(); yaw = mode.pose().yaw;
      step(mode, w, 1 / 60);
    }
    expect(mode.mode).toBe('walking');
    expect(mode.walker.position.distanceTo(feet)).toBeLessThan(1e-3);
    expect(mode.walker.yaw).toBeCloseTo(yaw);
  });

  it('passes the surface tilt on while riding and bailing, level on foot', () => {
    const { w, skater, mode } = setup();
    Object.assign(skater, { _slopePitch: 0.4, _slopeRoll: 0.1 });
    expect(mode.pose()).toMatchObject({ pitch: 0.4, roll: 0.1 });
    mode.bail('unfinished');
    expect(mode.pose()).toMatchObject({ pitch: 0.4, roll: 0.1 });
    step(mode, w, 2.3);
    expect(mode.pose()).toMatchObject({ pitch: 0, roll: 0 });
  });

  it('tells the model which fall, only while bailing', () => {
    const { w, mode } = setup();
    expect(mode.bailView).toBeNull();
    mode.bail('wall', 12);
    expect(mode.bailView).toMatchObject({ fall: 'wallBounce', fallT: 0, getupT: null });
    step(mode, w, 2.3);
    expect(mode.bailView).toBeNull();
  });

  it('forgets the fall on a zone switch, and the next bail starts from its first frame', () => {
    const { w, mode } = setup();
    mode.bail('drop');
    step(mode, w, 0.5);
    mode.resetToSpawn({ x: 3, y: 0, z: 4 }, Math.PI);
    expect(mode.bailView).toBeNull();
    expect(mode.pose()).toMatchObject({ pitch: 0, roll: 0, yaw: Math.PI });
    mode.bail('manual');
    expect(mode.bailView).toMatchObject({ fall: 'sitBack', fallT: 0, getupT: null });
    expect(mode.pose().feet.x).toBe(3);
  });

  it('falls to either side', () => {
    const sides = [0.1, 0.9].map((r) => {
      const w = world();
      const mode = new RiderMode(new Skater(w, { x: 0, y: 0.9, z: 0 }), new Board(), new Walker(), () => r);
      mode.bail('crooked');
      return mode.bailView!.side;
    });
    expect(new Set(sides).size).toBe(2);
  });
});

it('is up sooner with a rider who is used to falling', () => {
  const time = (rider: RiderTuning) => {
    const w = world(), skater = new Skater(w, { x: 0, y: 0.9, z: 0 }), mode = new RiderMode(skater, new Board(), new Walker(), () => 0.5);
    skater.rider = rider;
    mode.bail('crooked');
    let t = 0;
    while (mode.mode === 'bailing' && t < 5) { step(mode, w, 1 / 60); t += 1 / 60; }
    return t;
  };
  expect(time(tuningOf('clown'))).toBeLessThan(time(NEUTRAL) * 0.7);
});

describe('RiderMode bails from odd places', () => {
  /** Skater stand-in holding just what a bail reads */
  const from = (s: Partial<Record<'yaw' | 'spinAngle' | 'slopePitch' | 'slopeRoll' | 'verticalSpeed', number>> & { grindType?: string; isAirborne?: boolean; y?: number }) => {
    const skater = {
      feet: new THREE.Vector3(0, (s.y ?? 0.9) - 0.9, 0), speed: 6, yaw: 0, spinAngle: 0, slopePitch: 0, slopeRoll: 0,
      verticalSpeed: 0, grindType: null, isAirborne: false, rider: NEUTRAL, clearHeld() {}, ...s,
    } as unknown as Skater;
    return new RiderMode(skater, new Board(), new Walker(), () => 0.75);
  };

  it('starts a grind bail on the rail, and off to one side of it', () => {
    const mode = from({ grindType: 'fifty_fifty', y: 1.5 });
    mode.bail('unfinished');
    expect(mode.riderFeet.y).toBeCloseTo(0.6);
    expect(mode.board.position.y).toBeCloseTo(0.6);
    step(mode, world(), 1);
    expect(Math.abs(mode.riderFeet.x)).toBeGreaterThan(0.2);
  });

  it('keeps rising after a wall hit on the way up', () => {
    const mode = from({ isAirborne: true, verticalSpeed: 2.4, y: 2 });
    mode.bail('wall', 12);
    step(mode, world(), 0.1);
    expect(mode.riderFeet.y).toBeGreaterThan(1.2);
  });

  it('leaves the board lying on the slope it was ridden on', () => {
    const mode = from({ slopePitch: 0.8, slopeRoll: 0.1 });
    mode.bail('crooked');
    expect(mode.board.pitch).toBeCloseTo(0.8);
    expect(mode.board.roll).toBeCloseTo(0.1);
    // Turned half way round, its nose points down the same slope
    const turned = from({ slopePitch: 0.8, slopeRoll: 0.1, spinAngle: Math.PI });
    turned.bail('crooked');
    expect(turned.board.pitch).toBeCloseTo(-0.8);
    expect(turned.board.roll).toBeCloseTo(-0.1);
  });
});
