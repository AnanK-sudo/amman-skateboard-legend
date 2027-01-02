import { describe, expect, it } from 'vitest';
import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { Skater, type LandingEvent, type SkaterInput } from '@/player/Skater';
import { judgeLanding } from '@/player/LandingJudge';
import { animFor } from '@/player/anim/tricks';
import { TRICKS } from '@/player/tricks/catalog';
import { Rail } from '@/world/objects/Rail';
import { Ledge } from '@/world/objects/Ledge';

const IDLE: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
const DT = 1 / 60;

/** Riding along +Z from the origin, with things put across the way */
function ride(speed: number, build?: (world: CANNON.World) => void) {
  const world = new CANNON.World(), ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  world.addBody(ground);
  build?.(world);
  const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
  s.reset({ x: 0, y: 0, z: 0 }, 0, speed);
  s.update(DT, IDLE);
  return s;
}

/** Plays on until so many landings; what was landed, whether a landing or a wall went wrong, and how high it got */
function play(s: Skater, landings = 1, each: (i: number) => Partial<SkaterInput> = () => ({})): { tricks: string[]; clean: boolean; hit: boolean; top: number } {
  const tricks: string[] = [];
  let clean = true, hit = false, top = 0;
  for (let i = 0; i < 200 && landings > 0; i++) {
    s.update(DT, { ...IDLE, ...each(i) });
    top = Math.max(top, s.feet.y);
    if (s.consumeWallHit()) hit = true;
    const l: LandingEvent | null = s.consumeLanding();
    if (!l) continue;
    landings--;
    tricks.push(...l.airTricks);
    clean &&= judgeLanding(l.snapshot).clean;
    s.landClean(l.halfTurns);
  }
  return { tricks, clean, hit, top };
}

const rail = (z: number, height = 0.5) => (world: CANNON.World) => { new Rail({ position: new THREE.Vector3(0, 0, z), length: 6, height }, world); };
const ledge = (z: number, height: number) => (world: CANNON.World) => { new Ledge({ position: new THREE.Vector3(0, 0, z), length: 6, height, width: 0.6 }, world); };

describe('Hippie jump', () => {
  it('lands back on the board on the flat, at any speed', () => {
    for (const speed of [2, 5, 8, 12]) {
      const s = ride(speed);
      expect(s.startStep('hippie')).toBe(true);
      expect(play(s), String(speed)).toMatchObject({ tricks: ['hippie'], clean: true, hit: false });
    }
  });
  it('counts for more over a rail, which the board rolls under', () => {
    const s = ride(8, rail(3));
    s.startStep('hippie');
    expect(play(s)).toMatchObject({ tricks: ['hippie_over'], clean: true, hit: false });
  });
  it('is never begun where it would come down on the rail', () => {
    for (let z = 1; z < 9; z += 0.25) {
      const s = ride(8, rail(z));
      s.startStep('hippie');
      if (s.hippie) expect(play(s).clean, String(z)).toBe(true);
    }
  });
  it('keeps a flip pressed on the way for when the feet are back', () => {
    const s = ride(8);
    s.startStep('hippie');
    for (let i = 0; i < 10; i++) s.update(DT, IDLE);
    expect(s.pressFlip('heelflip', true)).toBe('next');
    expect(play(s, 2)).toMatchObject({ tricks: ['hippie', 'heelflip'], clean: true });
  });
  it('does not spin or steer: the board cannot follow', () => {
    const s = ride(8), yaw = s.yaw;
    s.startStep('hippie');
    play(s, 1, () => ({ spinLeft: true, left: true }));
    expect(s.yaw).toBeCloseTo(yaw, 5);
    expect(s.spinAngle).toBeCloseTo(0, 5);
  });
});

describe('Wallie', () => {
  it('goes up and over a low wall wherever the key was pressed before it, and never runs into it', () => {
    for (const height of [0.35, 0.6, 1]) for (const speed of [3, 6, 9, 12]) for (let z = 1; z < Math.min(4.2, speed * 0.45); z += 0.3) {
      const s = ride(speed, ledge(z, height)), at = `${height} ${speed} ${z.toFixed(1)}`;
      s.startStep('boneless');
      const r = play(s);
      expect(r, at).toMatchObject({ tricks: ['wallie'], clean: true, hit: false });
      expect(r.top, at).toBeGreaterThan(height);
    }
  });
  it('takes no wall too high for it', () => {
    const s = ride(8, ledge(3, 2));
    s.startStep('boneless');
    expect(play(s).tricks).not.toContain('wallie');
  });
});

describe('One foot', () => {
  it('fastplant goes higher than a boneless', () => {
    const [a, b] = ['boneless', 'fastplant'].map((id) => { const s = ride(6); s.startStep(id); return play(s); });
    expect(b.clean).toBe(true);
    expect(b.top).toBeGreaterThan(a.top + 0.15);
  });
  it('K in an ollie, with a direction, takes a foot off', () => {
    for (const [twist, forward, id] of [[0, true, 'ollie_north'], [1, false, 'ollie_south'], [0, false, 'body_varial']] as const) {
      const s = ride(6);
      for (let i = 0; i < 20; i++) s.update(DT, { ...IDLE, ollieHeld: true });
      s.update(DT, IDLE);
      s.pressMove(false, twist, forward);
      expect(play(s)).toMatchObject({ tricks: [id], clean: true });
    }
  });
  it('each has a way to move', () => {
    for (const id of ['hippie', 'fastplant', 'wallie', 'ollie_north', 'ollie_south']) { expect(animFor(id), id).not.toBeNull(); expect(TRICKS[id], id).toBeDefined(); }
  });
});

describe('Wallplant', () => {
  const wall = (z: number, turn = 0) => (world: CANNON.World) => {
    const b = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(8, 2, 0.5)) });
    b.position.set(0, 2, z + 0.5);
    b.quaternion.setFromEuler(0, turn, 0);
    world.addBody(b);
  };
  it('turns a wall straight ahead into a way back, wherever the key was pressed', () => {
    for (const speed of [4, 7, 10]) for (let z = 0.8; z < Math.min(7.5, speed * 0.7); z += 0.3) {
      const s = ride(speed, wall(z)), at = `${speed} ${z.toFixed(1)}`;
      s.startStep('boneless');
      expect(play(s), at).toMatchObject({ tricks: ['wallplant'], clean: true, hit: false });
      expect(Math.cos(s.yaw), at).toBeLessThan(-0.99);
      expect(s.spinAngle, at).toBeCloseTo(0, 1);
      expect(s.speed, at).toBeGreaterThan(3);
      expect(s.feet.z, at).toBeLessThan(z);
    }
  });
  it('bounces off a wall that stands at an angle like a ball would', () => {
    const s = ride(7, wall(3, 0.4));
    s.startStep('boneless');
    expect(play(s)).toMatchObject({ tricks: ['wallplant'], clean: true, hit: false });
    expect(Math.abs(Math.cos(s.yaw) + Math.cos(0.8))).toBeLessThan(0.02);
  });
});

describe('K in a manual', () => {
  it('takes the free foot off, counts once, and puts it back', () => {
    const s = ride(7);
    s.startManual('manual');
    s.pressMove(false, 0);
    expect(s.manualTrick).toBe('one_foot_manual');
    expect(s.consumeStarted()).toEqual(['one_foot_manual']);
    s.pressMove(false, 0);
    expect(s.manualTrick).toBe('manual');
    expect(s.consumeStarted()).toEqual([]);
    s.pressMove(false, 0);
    s.pivot();
    expect(s.manualTrick).toBe('nose_manual');
  });
});
