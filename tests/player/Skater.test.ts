import { describe, it, expect } from 'vitest';
import { Skater, SkaterInput } from '@/player/Skater';
import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { Ramp } from '@/world/objects/Ramp';
import { QuarterPipe } from '@/world/objects/QuarterPipe';
import { SkatePark } from '@/world/zones/SkatePark';
import { groundBelow, sampleContact } from '@/player/physicsRays';
import { LaunchRamp } from '@/world/objects/LaunchRamp';
import { judgeLanding } from '@/player/LandingJudge';

function makeWorld(): CANNON.World {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  world.addBody(ground);
  return world;
}

const baseInput: SkaterInput = {
  forward: false, backward: false, left: false, right: false,
  ollieHeld: false, spinLeft: false, spinRight: false,
};

describe('Skater', () => {
  it('creates a physics body added to the world', () => {
    const world = makeWorld();
    const skater = new Skater(world);
    expect(world.bodies.length).toBe(2); // ground + skater
  });

  it('starts at spawn position', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 5, y: 1, z: 3 });
    expect(skater.body.position.x).toBe(5);
    expect(skater.body.position.z).toBe(3);
  });

  it('accelerates forward when W is pressed', () => {
    const world = makeWorld();
    const skater = new Skater(world);
    const initialZ = skater.body.position.z;
    const input = { ...baseInput, forward: true };
    for (let i = 0; i < 60; i++) { skater.update(1/60, input); world.step(1/60); }
    expect(skater.body.position.z).not.toBe(initialZ);
  });

  it('turns when A/D is pressed', () => {
    const world = makeWorld();
    const skater = new Skater(world);
    const initialYaw = skater.yaw;
    const input = { ...baseInput, forward: true, left: true };
    for (let i = 0; i < 30; i++) { skater.update(1/60, input); world.step(1/60); }
    expect(skater.yaw).not.toBe(initialYaw);
  });

  it('speed is capped at max speed', () => {
    const world = makeWorld();
    const skater = new Skater(world);
    const input = { ...baseInput, forward: true };
    for (let i = 0; i < 600; i++) { skater.update(1/60, input); world.step(1/60); }
    expect(skater.speed).toBeLessThanOrEqual(skater.maxSpeed + 0.5);
  });
});

function addBox(world: CANNON.World, x: number, z: number, hw: number, h: number, hd: number): void {
  world.addBody(new CANNON.Body({
    type: CANNON.Body.STATIC,
    shape: new CANNON.Box(new CANNON.Vec3(hw, h / 2, hd)),
    position: new CANNON.Vec3(x, h / 2, z),
  }));
}

function ride(world: CANNON.World, skater: Skater, frames: number, input: Partial<SkaterInput> = {}): void {
  for (let i = 0; i < frames; i++) { skater.update(1 / 60, { ...baseInput, forward: true, ...input }); world.step(1 / 60); }
}

describe('Skater facing', () => {
  it('rolls toward the direction the model and camera treat as forward (+Z rotated by yaw)', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, skater, 60);
    const p = skater.body.position;
    const along = p.x * Math.sin(skater.yaw) + p.z * Math.cos(skater.yaw);
    expect(along).toBeGreaterThan(1);
  });

  it('spawns heading toward -Z so zone layouts keep their old direction', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, skater, 60);
    expect(skater.body.position.z).toBeLessThan(-1);
  });
});

// Obstacles sit ahead on -Z, front face at z = -5
describe('Skater collision', () => {
  const cases: [string, (w: CANNON.World) => void][] = [
    ['a wall hit head-on', w => addBox(w, 0, -6, 2, 4, 1)],
    ['a wall whose edge overlaps the body off-center', w => addBox(w, 2.2, -6, 2, 4, 1)],
    ['a knee-high ledge', w => addBox(w, 0, -6, 2, 0.6, 1)],
    ['a thin pole slightly off-center', w => addBox(w, 0.2, -5.1, 0.1, 3, 0.1)],
  ];
  for (const [name, setup] of cases) {
    it(`stops at ${name} instead of passing through it`, () => {
      const world = makeWorld();
      setup(world);
      const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
      const box = world.bodies.find((b) => b.shapes[0] instanceof CANNON.Box && b !== skater.body)!;
      // Still pushing they are turned along it, and may ride off past its end
      for (let i = 0; i < 180; i++) {
        ride(world, skater, 1);
        const { x, z } = skater.body.position, half = (box.shapes[0] as CANNON.Box).halfExtents;
        expect(Math.abs(x - box.position.x) < half.x && Math.abs(z - box.position.z) < half.z).toBe(false);
      }
      expect(skater.body.position.y - 0.9).toBeLessThan(0.05);
    });
  }

  it('climbs out when spawned inside a low platform instead of getting stuck', () => {
    const world = makeWorld();
    addBox(world, 0, -2, 3, 0.5, 4);
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, skater, 60);
    expect(skater.body.position.y - 0.9).toBeCloseTo(0.5, 1);
    expect(skater.body.position.z).toBeLessThan(-2);
  });

  it('loses its speed when it hits a wall head-on', () => {
    const world = makeWorld();
    addBox(world, 0, -6, 2, 4, 1);
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, skater, 120);
    expect(skater.speed).toBeLessThan(1);
  });

  it('rolls over a low curb', () => {
    const world = makeWorld();
    addBox(world, 0, -6, 2, 0.12, 1);
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, skater, 180);
    expect(skater.body.position.z).toBeLessThan(-8);
  });

  it('still rides up a ramp', () => {
    const world = makeWorld();
    new LaunchRamp({ position: new THREE.Vector3(0.03, 0, -6), width: 4, height: 1.2, rotation: Math.PI / 2 }, world);
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    let peak = 0;
    for (let i = 0; i < 120; i++) { ride(world, skater, 1); peak = Math.max(peak, skater.body.position.y - 0.9); }
    expect(peak).toBeGreaterThan(0.6);
  });

  it('lands on top of a ledge after an ollie', () => {
    const world = makeWorld();
    addBox(world, 0, -15, 2, 0.5, 10);
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, skater, 38);
    ride(world, skater, 12, { ollieHeld: true });
    ride(world, skater, 1);
    ride(world, skater, 40);
    expect(skater.body.position.z).toBeLessThan(-5);
    expect(skater.body.position.y - 0.9).toBeCloseTo(0.5, 1);
  });
});

describe('Skater trick state', () => {
  it('exposes the playing trick and its progress for the visible model', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    skater.startFlip('kickflip');
    skater.update(0.1, baseInput);
    expect(skater.trick).toBe('kickflip');
    expect(skater.trickProgress).toBeGreaterThan(0.15);
    expect(skater.trickProgress).toBeLessThan(0.25);
  });
});

describe('Skater pushing', () => {
  it('reaches a useful speed from rest within two seconds of holding forward', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, skater, 120);
    expect(skater.speed).toBeGreaterThan(8);
  });

  it('only gains speed while the push foot is on the ground', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    for (let i = 0; i < 240; i++) {
      const before = skater.speed;
      skater.update(1 / 60, { ...baseInput, forward: true });
      if (skater.speed > before + 1e-9) expect(skater.pushState.phase).toBe('contact');
    }
  });
});

describe('Skater animation facts', () => {
  const OLLIE_AIRTIME = (2 * 6) / (9.82 * 2);

  it('stretches a kickflip to fill most of the airtime', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    skater.startFlip('kickflip');
    skater.update(OLLIE_AIRTIME * 0.85 / 2, baseInput);
    expect(skater.trickProgress).toBeCloseTo(0.5, 1);
  });

  it('reports turn input and braking', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    for (let i = 0; i < 40; i++) skater.update(1 / 60, { ...baseInput, left: true, backward: true });
    expect(skater.turnInput).toBe(1);
    expect(skater.braking).toBe(true);
  });
});

function airtimeOf(skater: Skater, world: CANNON.World, input: Partial<SkaterInput> = {}): number {
  let t = 0;
  while (skater.isAirborne && t < 3) { skater.update(1 / 120, { ...baseInput, ...input }); world.step(1 / 120); t += 1 / 120; }
  return t;
}

describe('Charged ollie', () => {
  it('pops higher the longer Space is held, up to 0.4 s', () => {
    const jump = (hold: number) => {
      const world = makeWorld();
      const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
      for (let t = 0; t < hold; t += 1 / 120) skater.update(1 / 120, { ...baseInput, ollieHeld: true });
      skater.update(1 / 120, baseInput);
      return airtimeOf(skater, world);
    };
    expect(jump(0.4)).toBeGreaterThan(jump(0.02) * 1.3);
    expect(jump(0.8)).toBeCloseTo(jump(0.4), 1);
  });

  it('crouches while held', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    skater.update(0.2, { ...baseInput, ollieHeld: true });
    expect(skater.crouch).toBeGreaterThan(0.4);
    expect(skater.isGrounded).toBe(true);
  });
});

describe('Spins and fakie', () => {
  it('spins at 540 degrees per second while Q or E is held in the air', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    skater.startFlip('kickflip');
    skater.update(0.2, { ...baseInput, spinLeft: true });
    expect(skater.spinAngle).toBeCloseTo(Math.PI * 0.6, 2);
  });

  it('reports half turns and residual at touchdown, and a landed 180 rides fakie', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    skater.update(1 / 120, { ...baseInput, ollieHeld: true });
    skater.update(1 / 120, baseInput);
    // 1/3 s of spin is exactly 180 degrees
    for (let t = 0; t < 1 / 3 - 1e-9; t += 1 / 120) skater.update(1 / 120, { ...baseInput, spinRight: true });
    airtimeOf(skater, world);
    const landing = skater.consumeLanding()!;
    expect(landing.halfTurns).toBe(-1);
    expect(Math.abs(landing.snapshot.spinResidualDeg)).toBeLessThan(5);
    skater.landClean(landing.halfTurns);
    expect(skater.fakie).toBe(true);
    expect(skater.spinAngle).toBe(0);
  });
});

describe('Spins for thumbs', () => {
  // Whatever the thumb does, the rider comes down on a half turn
  it.each([4, 10, 16, 24, 60])('held for %i frames lands square', (held) => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 1, z: 0 });
    skater.easySpin = true;
    ride(world, skater, 30);
    ride(world, skater, 40, { forward: true });
    ride(world, skater, 26, { ollieHeld: true });
    ride(world, skater, 2);
    let last = skater.spinAngle;
    for (let i = 0; i < 120 && skater.isAirborne; i++) { last = skater.spinAngle; ride(world, skater, 1, { spinLeft: i < held }); }
    expect(Math.abs(last / Math.PI - Math.round(last / Math.PI)) * 180).toBeLessThan(12);
  });
});

describe('Brushing along a rail', () => {
  const along = (half: number, top = 0.55) => {
    const world = makeWorld(), skater = new Skater(world, { x: 0, y: 1, z: 0 });
    // Level, and running the way the rider goes (-Z), from just ahead
    const bar = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(half, 0.06, 40)), position: new CANNON.Vec3(-half - 0.02, top, -41) });
    world.addBody(bar);
    bar.updateAABB();
    ride(world, skater, 50, { forward: true });
    const before = skater.speed;
    // A touch of drift into it
    for (let i = 0; i < 90; i++) ride(world, skater, 1, { forward: true, left: i === 20 });
    return { before, after: skater.speed, skater };
  };
  it('slides on past it instead of stopping dead', () => {
    const { before, after, skater } = along(0.035);
    expect(skater.feet.z).toBeLessThan(-12);
    expect(after).toBeGreaterThan(before * 0.9);
    expect(skater.feet.y).toBeCloseTo(0, 1);
  });
});

describe('Steering by how much', () => {
  const turned = (steer: number | undefined, left: boolean, run = 60) => {
    const world = makeWorld(), skater = new Skater(world, { x: 0, y: 1, z: 0 });
    ride(world, skater, run, { forward: true });
    const from = skater.yaw;
    ride(world, skater, 30, { left, steer });
    return Math.abs(skater.yaw - from);
  };
  it('turns less for less, and as keys do when there is no stick', () => {
    expect(turned(0, false)).toBe(0);
    expect(turned(-0.3, true)).toBeLessThan(turned(-1, true) * 0.4);
    // Half a second at 2.5 radians a second, less the tenth it takes to lean over
    expect(turned(undefined, true)).toBeCloseTo(2.5 * 0.4, 1);
  });
  it('leans into a turn with keys and straightens when they are let go', () => {
    const world = makeWorld(), skater = new Skater(world, { x: 0, y: 1, z: 0 });
    ride(world, skater, 60, { forward: true });
    ride(world, skater, 1, { left: true });
    expect(skater.turnInput).toBeGreaterThan(0.05);
    expect(skater.turnInput).toBeLessThan(0.3);
    ride(world, skater, 30, { left: true });
    expect(skater.turnInput).toBe(1);
    ride(world, skater, 20, {});
    expect(skater.turnInput).toBeCloseTo(0, 9);
  });
  it('answers the phone stick as quickly as ever, and never jumps', () => {
    const world = makeWorld(), skater = new Skater(world, { x: 0, y: 1, z: 0 });
    ride(world, skater, 20, { steer: 0 });
    ride(world, skater, 6, { steer: -1 });
    expect(skater.turnInput).toBeGreaterThan(0.95);
    ride(world, skater, 6, { steer: 0 });
    expect(Math.abs(skater.turnInput)).toBeLessThan(0.05);
  });
  it('keeps its speed with down held in the air', () => {
    const world = makeWorld(), skater = new Skater(world, { x: 0, y: 1, z: 0 });
    ride(world, skater, 120, { forward: true, steer: 0 });
    ride(world, skater, 26, { ollieHeld: true, steer: 0 });
    ride(world, skater, 2, { steer: 0 });
    const before = skater.speed;
    ride(world, skater, 12, { backward: true, steer: 0 });
    expect(skater.isAirborne).toBe(true);
    expect(skater.speed).toBeGreaterThan(before * 0.97);
  });
  it('lines up with a rail ahead, but not against the thumb', () => {
    const off = (steer: number | undefined, help = true) => {
      const world = makeWorld(), skater = new Skater(world, { x: 0, y: 1, z: 0 });
      ride(world, skater, 90, { forward: true, steer: 0 });
      const from = skater.yaw;
      if (help) skater.findLine = () => ({ yaw: from + 0.2, aside: 0 });
      ride(world, skater, 60, { steer });
      return skater.yaw - from;
    };
    expect(off(0)).toBeCloseTo(0.2);
    expect(off(0, false)).toBe(0);
    expect(off(undefined)).toBe(0);
    expect(off(0.2)).toBeCloseTo(off(0.2, false));
    expect(off(1)).toBeCloseTo(off(1, false));
  });
  it('is calmer at speed', () => {
    expect(turned(-1, true, 600)).toBeLessThan(turned(-1, true, 10) * 0.95);
  });
});

describe('Landing snapshot', () => {
  it('flags a flip thrown too late to finish turning', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    skater.update(1 / 120, { ...baseInput, ollieHeld: true });
    skater.update(1 / 120, baseInput);
    // Fall until just above the ground, then throw the flip
    let prevY = skater.position.y, falling = false;
    while (skater.isAirborne && !(falling && skater.position.y < 1.05)) {
      skater.update(1 / 120, baseInput);
      falling = skater.position.y < prevY;
      prevY = skater.position.y;
    }
    expect(skater.startFlip('kickflip')).toBe(true);
    airtimeOf(skater, world);
    const p = skater.consumeLanding()!.snapshot.flipProgress;
    expect(p).not.toBeNull();
    expect(p!).toBeLessThan(0.85);
  });

  it('records grab ticks and a grab still held at touchdown', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    skater.update(1 / 120, { ...baseInput, ollieHeld: true });
    skater.update(1 / 120, baseInput);
    expect(skater.startGrab('indy')).toBe(true);
    airtimeOf(skater, world);
    const landing = skater.consumeLanding()!;
    expect(landing.snapshot.grabHeld).toBe(true);
    expect(landing.grabTicks).toBeGreaterThan(2);
    expect(landing.airTricks).toEqual(['indy']);
  });

  it('measures the drop from the highest point', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 4.9, z: 0 });
    skater.update(1 / 120, baseInput);
    airtimeOf(skater, world, { ollieHeld: true });
    const s = skater.consumeLanding()!.snapshot;
    expect(s.dropHeight).toBeCloseTo(4, 1);
    expect(s.crouched).toBe(true);
  });

  it('reports a hard wall hit with speed before and after', () => {
    const world = makeWorld();
    addBox(world, 0, -6, 2, 4, 1);
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    let hit: { before: number; after: number } | null = null;
    for (let i = 0; i < 240 && !hit; i++) { skater.update(1 / 60, { ...baseInput, forward: true }); hit = skater.consumeWallHit(); }
    expect(hit!.before).toBeGreaterThan(3);
    expect(hit!.after).toBeLessThan(hit!.before * 0.3);
  });
});

describe('Manual', () => {
  it('fails when the balance is ignored, and blocks pushing meanwhile', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, skater, 90);
    expect(skater.startManual('manual')).toBe(true);
    let failed = false;
    for (let i = 0; i < 900 && !failed; i++) { skater.update(1 / 60, baseInput); failed = skater.consumeManualFail(); }
    expect(failed || skater.manualTrick === null).toBe(true);
  });

  it('ignores a push key still held from before the manual', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, skater, 90);
    skater.startManual('nose_manual');
    for (let i = 0; i < 90; i++) skater.update(1 / 60, { ...baseInput, forward: true });
    expect(skater.manualTrick).toBe('nose_manual');
    // Let go once and W leans again
    skater.update(1 / 60, baseInput);
    const before = skater.manualBalance!;
    for (let i = 0; i < 15; i++) skater.update(1 / 60, { ...baseInput, forward: true });
    expect(skater.manualBalance! - before).toBeGreaterThan(0.15);
  });

  it('sets the board down safely', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, skater, 90);
    expect(skater.endManual()).toBe(false);
    skater.startManual('manual');
    expect(skater.endManual()).toBe(true);
    skater.update(1 / 60, baseInput);
    expect(skater.manualTrick).toBeNull();
    expect(skater.consumeManualFail()).toBe(false);
    expect(skater.isGrounded).toBe(true);
  });

  const landing = (pressAt: number, id = 'manual') => {
    const world = makeWorld();
    const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, s, 90);
    s.startFlip('kickflip');
    for (let i = 0; i < 120 && s.isAirborne; i++) {
      // Time left to the ground, under the game's gravity
      const h = s.feet.y, v = s.verticalSpeed, left = (v + Math.sqrt(v * v + 2 * 19.64 * h)) / 19.64;
      if (left <= pressAt) { s.pressShift(id); pressAt = -1; }
      s.update(1 / 60, baseInput);
    }
    s.landClean(s.consumeLanding()!.halfTurns);
    return s;
  };

  it('lands in a manual when Shift came just before touchdown', () => {
    const s = landing(0.2, 'nose_manual');
    expect(s.manualTrick).toBe('nose_manual');
    expect(s.consumeStarted()).toEqual(['nose_manual']);
    expect(s.consumeStarted()).toEqual([]);
  });

  it('forgets a Shift pressed too early', () => {
    expect(landing(0.4).manualTrick).toBeNull();
  });

  it('drops a waiting Shift on a bail', () => {
    const world = makeWorld();
    const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, s, 90);
    s.startFlip('kickflip');
    s.pressShift('manual');
    s.clearHeld();
    s.landClean(0);
    expect(s.manualTrick).toBeNull();
    expect(s.consumeStarted()).toEqual([]);
  });

  it('pops out of a manual with Space', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, skater, 90);
    skater.startManual('manual');
    skater.update(1 / 60, { ...baseInput, ollieHeld: true });
    skater.update(1 / 60, baseInput);
    expect(skater.manualTrick).toBeNull();
    expect(skater.isAirborne).toBe(true);
  });
});

describe('Clearing held state', () => {
  it('drops a held grab and a charge (zone switch)', () => {
    const world = makeWorld();
    const skater = new Skater(world, { x: 0, y: 0.9, z: 0 });
    skater.update(0.2, { ...baseInput, ollieHeld: true });
    skater.clearHeld();
    expect(skater.crouch).toBe(0);
    skater.update(1 / 60, baseInput);
    expect(skater.isGrounded).toBe(true);
  });
});

// ── Slopes ──────────────────────────────────────────────────────────────────

const TRACK_X = 0.03; // off the trimesh diagonals along the centre line

/** Ground plus a 2.5 m quarter pipe whose foot is at z = -6, climbing toward -Z (the spawn heading) */
function qpWorld(height = 2.5): { world: CANNON.World; footZ: number; copingZ: number } {
  const world = makeWorld();
  for (const b of world.bodies) b.aabbNeedsUpdate = true;
  const probe = new QuarterPipe({ position: new THREE.Vector3(), width: 6, height }, new CANNON.World());
  // rotation PI/2 sends local +X to world -Z
  const centreZ = -6 + probe.footLocalX;
  const qp = new QuarterPipe({ position: new THREE.Vector3(0, 0, centreZ), width: 6, height, rotation: Math.PI / 2 }, world);
  return { world, footZ: centreZ - qp.footLocalX, copingZ: centreZ - qp.topLocalX };
}

function setSpeed(s: Skater, v: number): void { (s as unknown as { _speed: number })._speed = v; }
function feetY(s: Skater): number { return s.body.position.y - 0.9; }
function step(world: CANNON.World, s: Skater, input: Partial<SkaterInput> = {}, dt = 1 / 60): void {
  s.update(dt, { ...baseInput, ...input });
  world.step(dt);
}

describe('Reverts', () => {
  /** Rides up the pipe, gets air and comes back down; stops on the landing frame */
  const pipeLanding = () => {
    const { world, footZ } = qpWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: footZ + 30 });
    let flew = false;
    for (let i = 0; i < 1500; i++) {
      step(world, s, { forward: true });
      if (s.isAirborne && feetY(s) > 2) flew = true;
      const l = s.consumeLanding();
      if (flew && l) return { world, s, halfTurns: l.halfTurns };
    }
    throw new Error('never landed');
  };

  it('turns Shift into a revert just after landing on a pipe, and the next one into a manual', () => {
    const { world, s, halfTurns } = pipeLanding();
    s.landClean(halfTurns);
    const fakie = s.fakie;
    expect(s.onRamp).toBe(true);
    for (let i = 0; i < 9; i++) step(world, s);
    s.pressShift('manual');
    expect(s.consumeStarted()).toEqual(['revert']);
    expect(s.fakie).toBe(!fakie);
    // Looks the same on the first frame, and is square again within 0.35 s
    expect(Math.abs(s.spinAngle)).toBeCloseTo(Math.PI);
    s.pressShift('manual');
    expect(s.manualTrick).toBe('manual');
    for (let i = 0; i < 21; i++) step(world, s);
    expect(s.spinAngle).toBe(0);
  });

  it('is a plain manual once the moment has passed', () => {
    const { world, s, halfTurns } = pipeLanding();
    s.landClean(halfTurns);
    for (let i = 0; i < 30; i++) step(world, s);
    s.pressShift('manual');
    expect(s.consumeStarted()).toEqual(['manual']);
  });
});

describe('Catches and big moments', () => {
  /** Rides up the pipe; does() runs each frame in the air. Returns how many big moments and the landing */
  const pipeAir = (does: (s: Skater) => Partial<SkaterInput>) => {
    const { world, footZ } = qpWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: footZ + 30 });
    let moments = 0, vy = 99, flew = false;
    for (let i = 0; i < 1500; i++) {
      const high = s.isAirborne && feetY(s) > 1.5;
      flew ||= high;
      step(world, s, high ? does(s) : { forward: true });
      if (s.consumeBigMoment()) { moments++; vy = s.verticalSpeed; }
      const landing = s.consumeLanding();
      if (flew && landing) return { moments, vy, landing };
    }
    throw new Error('never landed');
  };

  it('shows the landing all through a plain pipe air, and only from the top on in a somersault', () => {
    const rising = (move: boolean) => {
      const up: boolean[] = [], down: boolean[] = [];
      let pressed = false;
      pipeAir((s) => {
        if (move && !pressed) { pressed = true; s.pressMove(false, 0); }
        else (s.verticalSpeed > 0 ? up : down).push(s.overLanding);
        return {};
      });
      return { up, down };
    };
    const plain = rising(false), flip = rising(true);
    expect(plain.up.every(Boolean)).toBe(true);
    expect(plain.down.every(Boolean)).toBe(true);
    expect(flip.up.slice(2).some(Boolean)).toBe(false);
    expect(flip.down[flip.down.length - 1]).toBe(true);
  });

  it('gives one big moment, at the top, for a spinning grab off a pipe', () => {
    const { moments, vy, landing } = pipeAir((s) => { if (!s.grabHeld) s.startGrab('indy'); return { spinLeft: true }; });
    expect(moments).toBe(1);
    expect(Math.abs(vy)).toBeLessThan(4.5);
    expect(landing.offPipe).toBe(true);
  });

  it('gives none for a grab without a spin, or a spin without a trick', () => {
    expect(pipeAir((s) => { if (!s.grabHeld) s.startGrab('indy'); return {}; }).moments).toBe(0);
    expect(pipeAir(() => ({ spinLeft: true })).moments).toBe(0);
  });

  it('gives none on the flat, and catches a flip once', () => {
    const world = makeWorld();
    const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, s, 90);
    s.startFlip('kickflip', 7.5);
    expect(s.airTuck).toBeGreaterThan(0.5);
    const caught: string[] = [];
    while (s.isAirborne) {
      s.update(1 / 60, { ...baseInput, spinLeft: true });
      expect(s.consumeBigMoment()).toBe(false);
      const c = s.consumeCatch();
      if (c) caught.push(c);
    }
    expect(caught).toEqual(['kickflip']);
    expect(s.consumeLanding()!.offPipe).toBe(false);
    expect(s.airTuck).toBe(0);
  });

  it('still pops an ollie tapped during a freeze', () => {
    const world = makeWorld();
    const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, s, 60);
    const frozen = (1 / 60) * 0.02;
    s.update(frozen, { ...baseInput, ollieHeld: true });
    s.update(frozen, baseInput);
    expect(s.isAirborne).toBe(true);
  });
});

describe('Skater on slopes', () => {
  it('keeps the board on a 35 degree face: both trucks within 3 cm of the surface', () => {
    const { world } = qpWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
    setSpeed(s, 10);
    let checked = 0;
    for (let i = 0; i < 120; i++) {
      step(world, s);
      if (s.isAirborne || Math.abs(THREE.MathUtils.radToDeg(s.slopePitch) - 35) > 5) continue;
      const p = s.body.position, f = [Math.sin(s.yaw), Math.cos(s.yaw)];
      for (const sign of [1, -1]) {
        const board = feetY(s) + sign * 0.4 * Math.tan(s.slopePitch);
        const ground = groundBelow(world, p.x + f[0] * 0.4 * sign, p.z + f[1] * 0.4 * sign, p.y + 2)!;
        expect(Math.abs(board - ground)).toBeLessThan(0.03);
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('slows climbing and speeds up descending', () => {
    const { world } = qpWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
    setSpeed(s, 7);
    let speedHalfway = -1, rolledBack = false, speedAtFoot = -1;
    for (let i = 0; i < 400; i++) {
      step(world, s);
      if (speedHalfway < 0 && feetY(s) > 0.5) speedHalfway = s.speed;
      if (s.fakie) rolledBack = true;
      if (rolledBack && feetY(s) < 0.01) { speedAtFoot = s.speed; break; }
    }
    expect(speedHalfway).toBeGreaterThan(0);
    expect(speedHalfway).toBeLessThan(6);
    expect(speedAtFoot).toBeGreaterThan(4);
  });

  it('stops below the coping at 6 m/s and rolls back down fakie', () => {
    const { world } = qpWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
    setSpeed(s, 6);
    let peak = 0;
    for (let i = 0; i < 300; i++) { step(world, s); peak = Math.max(peak, feetY(s)); }
    expect(peak).toBeGreaterThan(0.4);
    expect(peak).toBeLessThan(2.5);
    expect(s.fakie).toBe(true);
    expect(Math.cos(s.yaw)).toBeGreaterThan(0.9); // heading back toward +Z, down the face
    expect(s.isGrounded).toBe(true);
  });

  it('does not push up a steep face while W is held', () => {
    const { world } = qpWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
    setSpeed(s, 4);
    let peak = 0, rolledBack = false;
    for (let i = 0; i < 240; i++) { step(world, s, { forward: true }); peak = Math.max(peak, feetY(s)); if (s.fakie) rolledBack = true; }
    expect(peak).toBeLessThan(1.5);
    expect(rolledBack).toBe(true);
  });

  it('carves onto a quarter pipe at 45 degrees, tilting across it, and comes back down', () => {
    const { world } = qpWorld();
    const s = new Skater(world, { x: 1.5, y: 0.9, z: -5 });
    (s as unknown as { _yaw: number })._yaw = Math.PI + Math.PI / 4;
    setSpeed(s, 11);
    let peak = 0, maxRoll = 0, wallHit = false;
    for (let i = 0; i < 300; i++) {
      step(world, s);
      peak = Math.max(peak, feetY(s));
      maxRoll = Math.max(maxRoll, Math.abs(s.slopeRoll));
      if (s.consumeWallHit()) wallHit = true;
    }
    expect(peak).toBeGreaterThan(0.5);
    expect(maxRoll).toBeGreaterThan(THREE.MathUtils.degToRad(10));
    expect(wallHit).toBe(false);
    expect(feetY(s)).toBeLessThan(0.05);
  });

  it('lands on the surface when reset onto a ramp face', () => {
    const { world, footZ } = qpWorld();
    const s = new Skater(world);
    const z = footZ - 1.5;
    s.reset({ x: TRACK_X, y: groundBelow(world, TRACK_X, z, 5)!, z }, Math.PI);
    for (let i = 0; i < 10; i++) step(world, s);
    const p = s.body.position;
    expect(s.isGrounded).toBe(true);
    expect(Math.abs(feetY(s) - sampleContact(world, p.x, p.z, s.yaw, p.y + 2)!.y)).toBeLessThan(0.03);
  });

  it('rides the kink at the foot of a quarter pipe at speed without a jitter or a hop', () => {
    const { world } = qpWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
    setSpeed(s, 12);
    let last = 0;
    for (let i = 0; i < 40 && feetY(s) < 1.5; i++) {
      step(world, s);
      expect(s.isAirborne).toBe(false);
      expect(feetY(s)).toBeGreaterThanOrEqual(last - 0.001);
      last = feetY(s);
    }
  });

  it('keeps rolling back down when Space is held, and still pops once off the slope', () => {
    const { world } = qpWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
    setSpeed(s, 6);
    let i = 0;
    for (; i < 400 && !(s.fakie && feetY(s) < 0.01 && s.body.position.z > -5); i++) step(world, s, { ollieHeld: true });
    expect(s.fakie).toBe(true);
    expect(s.isGrounded).toBe(true);
    step(world, s, { ollieHeld: false });
    expect(s.isAirborne).toBe(true);
  });
});

describe('Skater on the park banks', () => {
  it('rolls up the fun box bank onto the top at full speed with no hop', () => {
    const world = new CANNON.World();
    new SkatePark().load(new THREE.Scene(), world);
    const s = new Skater(world, { x: 0, y: 0.9, z: 8 });
    setSpeed(s, 15);
    let peak = 0;
    for (let i = 0; i < 50; i++) { step(world, s, { forward: true }); peak = Math.max(peak, feetY(s)); }
    expect(peak).toBeGreaterThan(0.6);
    expect(peak).toBeLessThan(0.75);
  });
});

/** Ground plus a launch ramp whose foot is at z = -6, climbing toward -Z */
function launchWorld(): { world: CANNON.World; lipZ: number } {
  const world = makeWorld();
  for (const b of world.bodies) b.aabbNeedsUpdate = true;
  const probe = new LaunchRamp({ position: new THREE.Vector3(), width: 3, height: 1.2 }, new CANNON.World());
  const centreZ = -6 + probe.footLocalX;
  const lr = new LaunchRamp({ position: new THREE.Vector3(0, 0, centreZ), width: 3, height: 1.2, rotation: Math.PI / 2 }, world);
  return { world, lipZ: centreZ - lr.topLocalX };
}

/** Rides until the first touchdown, returning the landing and the peak feet height */
function untilLanding(world: CANNON.World, s: Skater, maxFrames: number, inputAt: (i: number) => Partial<SkaterInput> = () => ({}), dt = 1 / 60) {
  let peak = feetY(s), wasAir = false;
  for (let i = 0; i < maxFrames; i++) {
    step(world, s, inputAt(i), dt);
    peak = Math.max(peak, feetY(s));
    if (s.isAirborne) wasAir = true;
    const landing = s.consumeLanding();
    if (wasAir && landing) return { landing, peak, z: s.body.position.z, feet: feetY(s) };
  }
  return { landing: null, peak, z: s.body.position.z, feet: feetY(s) };
}

describe('Skater ramp air', () => {
  it('launches off a 1.2 m launch ramp above the lip and lands on the flat beyond it', () => {
    const { world, lipZ } = launchWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
    setSpeed(s, 15);
    const r = untilLanding(world, s, 240);
    expect(r.landing).not.toBeNull();
    expect(r.peak).toBeGreaterThan(1.2 + 0.4);
    expect(r.z).toBeLessThan(lipZ - 3);
    expect(r.feet).toBeLessThan(0.05);
  });

  it('does not launch off a 0.3 m curb at full speed', () => {
    const world = makeWorld();
    addBox(world, 0, -4, 2, 0.3, 1);
    const s = new Skater(world, { x: 0, y: 0.9, z: -1 });
    setSpeed(s, 15);
    let maxUp = 0;
    for (let i = 0; i < 40; i++) { step(world, s); maxUp = Math.max(maxUp, (s as unknown as { verticalVel: number }).verticalVel); }
    expect(s.body.position.z).toBeLessThan(-6);
    expect(maxUp).toBeLessThan(0.1);
  });

  it('goes straight up from a quarter pipe at full speed and lands back on the face, clean', () => {
    const { world } = qpWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
    setSpeed(s, 15);
    const r = untilLanding(world, s, 300);
    expect(r.landing).not.toBeNull();
    expect(r.peak).toBeGreaterThan(2.5 + 0.5);
    expect(r.feet).toBeGreaterThan(0.3);
    expect(r.feet).toBeLessThan(2.5);
    expect(judgeLanding(r.landing!.snapshot).clean).toBe(true);
  });

  it('turns round to come back down a quarter pipe forward, and comes down fakie with S held', () => {
    for (const straight of [false, true]) {
      const { world } = qpWorld();
      const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
      setSpeed(s, 15);
      const r = untilLanding(world, s, 300, () => ({ backward: straight && s.isAirborne }));
      expect(Math.abs(r.landing!.halfTurns)).toBe(straight ? 0 : 1);
      expect(Math.abs(r.landing!.airTurn)).toBe(straight ? 0 : 1);
      s.landClean(r.landing!.halfTurns);
      expect(s.fakie).toBe(straight);
      expect(Math.cos(s.yaw)).toBeGreaterThan(0.9); // travelling down the face, toward +Z
    }
  });

  it('still bails dropping 5 m flat onto the ground', () => {
    const world = makeWorld();
    const s = new Skater(world, { x: 0, y: 5.9, z: 0 });
    s.update(1 / 120, baseInput);
    const r = untilLanding(world, s, 120);
    expect(r.landing!.snapshot.dropHeight).toBeCloseTo(5, 0);
    expect(judgeLanding(r.landing!.snapshot)).toEqual({ clean: false, reason: 'drop' });
  });

  it('ollies partway up a quarter pipe: real airtime, and well above where the slope alone goes', () => {
    const run = (ollie: boolean) => {
      const { world } = qpWorld();
      const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
      setSpeed(s, 9);
      let peak = 0, airtime = 0;
      for (let i = 0; i < 200; i++) {
        step(world, s, { ollieHeld: ollie && feetY(s) < 0.6 && !s.isAirborne && !s.fakie });
        peak = Math.max(peak, feetY(s));
        if (s.isAirborne) airtime += 1 / 60;
      }
      return { peak, airtime };
    };
    const without = run(false), withOllie = run(true);
    expect(without.peak).toBeLessThan(2.5);
    expect(withOllie.airtime).toBeGreaterThan(0.6);
    expect(withOllie.peak).toBeGreaterThan(without.peak + 0.5);
  });

  it('leaves a grinding rider level and its speed to the grind on a slope', () => {
    const { world, footZ } = qpWorld();
    const s = new Skater(world);
    const z = footZ - 1.2;
    s.reset({ x: TRACK_X, y: groundBelow(world, TRACK_X, z, 5)!, z }, Math.PI);
    step(world, s);
    s.setGrinding('50-50');
    setSpeed(s, 5);
    step(world, s, { forward: true });
    expect(s.slopePitch).toBe(0);
    expect(s.speed).toBeGreaterThan(4.9);
  });

  it('does not tunnel into a quarter pipe at 10 frames per second', () => {
    const { world } = qpWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
    setSpeed(s, 15);
    for (let i = 0; i < 30; i++) {
      step(world, s, {}, 0.1);
      const p = s.body.position;
      const surface = groundBelow(world, p.x, p.z, 10)!;
      expect(feetY(s)).toBeGreaterThan(surface - 0.03);
    }
  });
});

// From the final review: curbs and edges are steps, not slopes
describe('Skater at curbs and edges (flat riding unchanged)', () => {
  // 0.25 m sidewalk spanning x -2..2, z -3..-5; its face is at z = -3, ahead of a rider heading -Z
  const curbWorld = () => { const w = makeWorld(); addBox(w, 0, -4, 2, 0.25, 1); return w; };

  it('stays put at rest beside a curb', () => {
    const world = curbWorld();
    const s = new Skater(world, { x: 0, y: 0.9, z: -2.8 });
    for (let i = 0; i < 60; i++) step(world, s);
    expect(s.fakie).toBe(false);
    expect(s.slopePitch).toBe(0);
    expect(Math.abs(s.body.position.z + 2.8)).toBeLessThan(0.05);
  });

  it('pushes from rest up onto a curb', () => {
    const world = curbWorld();
    const s = new Skater(world, { x: 0, y: 0.9, z: -2.75 });
    for (let i = 0; i < 120; i++) step(world, s, { forward: true });
    expect(s.fakie).toBe(false);
    expect(s.body.position.z).toBeLessThan(-3.5);
  });

  it('coasts at 2 m/s up onto a curb instead of bouncing back', () => {
    const world = curbWorld();
    const s = new Skater(world, { x: 0, y: 0.9, z: -2.5 });
    setSpeed(s, 2);
    for (let i = 0; i < 60; i++) step(world, s);
    expect(s.fakie).toBe(false);
    expect(feetY(s)).toBeCloseTo(0.25, 2);
  });

  it('rides along a sidewalk edge without leaning', () => {
    const world = curbWorld();
    const s = new Skater(world, { x: 1.92, y: 0.25 + 0.9, z: -3.2 });
    setSpeed(s, 3);
    for (let i = 0; i < 20; i++) { step(world, s); expect(Math.abs(s.slopeRoll)).toBeLessThan(0.05); }
  });
});

describe('Skater ollie at a lip', () => {
  it('pops when Space is released on the very frame the rider leaves a launch ramp', () => {
    const takeoffFrame = (() => {
      const { world } = launchWorld();
      const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
      setSpeed(s, 12);
      for (let i = 0; i < 120; i++) { step(world, s, { forward: true }); if (s.isAirborne) return i; }
      return -1;
    })();
    expect(takeoffFrame).toBeGreaterThan(0);
    for (const k of [takeoffFrame - 1, takeoffFrame]) {
      const { world } = launchWorld();
      const s = new Skater(world, { x: TRACK_X, y: 0.9, z: -5.5 });
      setSpeed(s, 12);
      const r = untilLanding(world, s, 240, (i) => ({ forward: true, ollieHeld: i < k }));
      expect(r.landing!.ollied).toBe(true);
    }
  });
});

describe('Skater J charge', () => {
  const FULL = 24; // 0.4 s at 60 fps
  const rider = (speed = 5) => {
    const world = makeWorld();
    const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
    setSpeed(s, speed);
    return { world, s };
  };

  it('pops a flip on release, as high as a Space ollie charged as long', () => {
    const a = rider();
    const ollie = untilLanding(a.world, a.s, 200, (i) => ({ ollieHeld: i < FULL }));
    const b = rider();
    let trickAtRelease = '';
    const flip = untilLanding(b.world, b.s, 200, (i) => {
      if (i === FULL + 1) trickAtRelease = b.s.trick;
      return { flipHeld: i < FULL ? 'kickflip' : null };
    });
    expect(flip.peak).toBeGreaterThan(0.5);
    expect(Math.abs(flip.peak - ollie.peak)).toBeLessThan(0.02);
    expect(trickAtRelease).toBe('kickflip');
    expect(flip.landing!.airTricks).toEqual(['kickflip']);
    expect(flip.landing!.ollied).toBe(false);
  });

  it('crouches and reports a charge cue while J is held on the ground', () => {
    const { world, s } = rider();
    for (let i = 0; i < 10; i++) step(world, s, { flipHeld: 'kickflip' });
    expect(s.isAirborne).toBe(false);
    expect(s.crouched).toBe(true);
    expect(s.framingCue).toBe('charge');
  });

  it('reports popped until the landing after a J flip, then none', () => {
    const { world, s } = rider();
    for (let i = 0; i < 20; i++) step(world, s, { flipHeld: 'kickflip' });
    const cues = new Set<string>();
    let landed = false;
    for (let i = 0; i < 120 && !landed; i++) {
      step(world, s, {});
      if (s.isAirborne) cues.add(s.framingCue);
      landed = s.consumeLanding() !== null;
    }
    expect(landed).toBe(true);
    expect([...cues]).toEqual(['popped']);
    expect(s.framingCue).toBe('none');
  });

  it('throws the flip in the air with no second pop when the rider rolls off a ledge while J is held', () => {
    const world = makeWorld();
    addBox(world, 0, -2, 2, 1, 2); // top at 1 m, edge at z -4
    const s = new Skater(world, { x: 0, y: 1.9, z: -2.5 });
    setSpeed(s, 4);
    let released = false;
    const r = untilLanding(world, s, 200, () => {
      if (s.isAirborne) released = true;
      return { flipHeld: released ? null : 'kickflip' };
    });
    expect(released).toBe(true);
    expect(r.peak).toBeLessThan(1.02);
    expect(r.landing!.airTricks).toEqual(['kickflip']);
  });

  it('lets Space own the charge when it is held first', () => {
    const { world, s } = rider();
    const r = untilLanding(world, s, 200, (i) => ({ ollieHeld: i < 20, flipHeld: i >= 5 && i < 20 ? 'kickflip' : null }));
    expect(r.landing!.ollied).toBe(true);
    expect(r.landing!.airTricks).toEqual([]);
  });

  it('lets J own the charge when it is held first', () => {
    const { world, s } = rider();
    const r = untilLanding(world, s, 200, (i) => ({ flipHeld: i < 20 ? 'kickflip' : null, ollieHeld: i >= 5 && i < 20 }));
    expect(r.landing!.ollied).toBe(false);
    expect(r.landing!.airTricks).toEqual(['kickflip']);
  });

  it('drops a held J on clearHeld: nothing fires on the later release', () => {
    const { world, s } = rider();
    for (let i = 0; i < 15; i++) step(world, s, { flipHeld: 'kickflip' });
    s.clearHeld();
    for (let i = 0; i < 5; i++) step(world, s, { flipHeld: 'kickflip' });
    expect(s.framingCue).toBe('none');
    for (let i = 0; i < 30; i++) {
      step(world, s, {});
      expect(s.isAirborne).toBe(false);
    }
    expect(s.trick).toBe('none');
  });

  it('reports air for a grab pressed in the air after a Space ollie, held until landing', () => {
    const { world, s } = rider();
    for (let i = 0; i < 20; i++) step(world, s, { ollieHeld: true });
    step(world, s, {});
    expect(s.isAirborne).toBe(true);
    expect(s.startGrab('indy')).toBe(true);
    const cues = new Set<string>();
    for (let i = 0; i < 120 && s.isAirborne; i++) { step(world, s, {}); if (s.isAirborne) cues.add(s.framingCue); }
    expect([...cues]).toEqual(['air']);
  });

  it('pops out of a manual into the flip on release', () => {
    const { world, s } = rider(6);
    expect(s.startManual('manual')).toBe(true);
    for (let i = 0; i < 15; i++) step(world, s, { flipHeld: 'kickflip' });
    step(world, s, {});
    expect(s.isAirborne).toBe(true);
    expect(s.trick).toBe('kickflip');
  });

  it('reports grind while grinding', () => {
    const { s } = rider();
    s.setGrinding('fifty_fifty');
    expect(s.framingCue).toBe('grind');
  });

  it('never reports a cue for a plain Space ollie', () => {
    const { world, s } = rider();
    const cues = new Set<string>();
    untilLanding(world, s, 200, (i) => { cues.add(s.framingCue); return { ollieHeld: i < 20 }; });
    expect([...cues]).toEqual(['none']);
  });
});

describe('K moves and big air', () => {
  type Run = { signature?: boolean; twist?: number; press?: 'air' | 'climb' | 'late'; runUp?: number; pop?: boolean; does?: (s: Skater, t: number) => Partial<SkaterInput> };
  /** Rides at a quarter pipe and pops near the lip; returns what happened up to the landing */
  const pipeRun = ({ signature = false, twist = 0, press, runUp = 20, pop = true, does }: Run) => {
    const { world, footZ } = qpWorld();
    const s = new Skater(world, { x: TRACK_X, y: 0.9, z: footZ + runUp });
    let air = 0, peak = 0, result: ReturnType<Skater['consumeMove']> = null, pressed = false;
    for (let i = 0; i < 1500; i++) {
      const high = feetY(s) > 1.2;
      if (s.isAirborne && high) air += 1 / 60;
      const due = press === 'climb' ? !s.isAirborne && feetY(s) > 0.8 : press === 'late' ? s.isAirborne && high && s.verticalSpeed < -5 : s.isAirborne && high && air > 0.1;
      if (press && due && !pressed) { pressed = true; s.pressMove(signature, twist); }
      // Crouch on the way up and let go close to the lip
      const held = pop && !s.isAirborne && feetY(s) > 0.2 && feetY(s) < 1.9;
      step(world, s, air === 0 ? { forward: true, ollieHeld: held } : does?.(s, air) ?? {});
      peak = Math.max(peak, feetY(s));
      result ??= s.consumeMove();
      const landing = s.consumeLanding();
      if (landing && air > 0) return { s, air, peak, result, landing, clean: judgeLanding(landing.snapshot).clean };
    }
    throw new Error('never landed');
  };

  it('gives at least 1.1 s of air from a 20 m run-up, back onto the pipe', () => {
    const r = pipeRun({});
    expect(r.air).toBeGreaterThan(1.1);
    expect(r.clean).toBe(true);
    r.s.landClean(0);
    expect(r.s.onRamp).toBe(true);
  });

  it.each([
    ['backflip', { press: 'air' }], ['mctwist', { press: 'air', twist: 1 }], ['handplant', { press: 'climb', pop: false }],
    ['seven_hills', { press: 'air', signature: true }], ['amman_900', { press: 'air', twist: -1, signature: true }], ['citadel_plant', { press: 'climb', pop: false, signature: true }],
  ] as [string, Run][])('lands a %s clean, back on the pipe', (id, run) => {
    const r = pipeRun(run);
    expect(r.result).toEqual({ id, signature: !!run.signature });
    expect(r.landing.airTricks).toEqual([id]);
    expect(r.landing.halfTurns).toBe(0);
    expect(r.clean).toBe(true);
    r.s.landClean(r.landing.halfTurns + r.landing.moveTurns);
    expect(r.s.onRamp).toBe(true);
    expect(r.s.spinAngle).toBe(0);
  });

  it('flips the board in the middle of a backflip and lands both', () => {
    let over: Skater['somersault'] = null, during = '';
    const r = pipeRun({ press: 'air', does: (s, air) => { if (air > 0.3 && !during && s.startFlip('kickflip')) { over = s.somersault; during = s.trick; } return {}; } });
    expect(over).toMatchObject({ id: 'backflip' });
    expect(during).toBe('kickflip');
    expect(r.landing.airTricks[0]).toBe('backflip');
    expect(r.landing.airTricks).toContain('kickflip');
    expect(r.clean).toBe(true);
  });

  it('makes the lip for a handplant from any run-up that gets most of the way up', () => {
    for (const runUp of [14, 17, 19, 22, 26, 30]) {
      const r = pipeRun({ press: 'climb', pop: false, runUp });
      expect(r.landing.airTricks).toEqual(['handplant']);
      expect(r.clean).toBe(true);
    }
  });

  it('refuses a move there is no air left for', () => {
    const r = pipeRun({ press: 'late' });
    expect(r.result).toBe('short');
    expect(r.landing.airTricks).toEqual([]);
    expect(r.clean).toBe(true);
  });

  it('spins 720 off a pipe, and settles onto the half turn when Q is let go', () => {
    const r = pipeRun({ does: (_, t) => ({ spinLeft: t < 0.93 }) });
    expect(Math.abs(r.landing.halfTurns)).toBe(4);
    expect(Math.abs(r.landing.snapshot.spinResidualDeg)).toBeLessThan(2);
  });

  it('turns over the board on a flat ollie, with a K pressed just before the pop', () => {
    for (const [signature, id] of [[false, 'body_varial'], [true, 'qahwa_flip']] as const) {
      const world = makeWorld();
      const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
      ride(world, s, 90);
      for (let i = 0; i < 30; i++) step(world, s, { ollieHeld: true });
      s.pressMove(signature, 0);
      step(world, s);
      while (s.isAirborne) step(world, s);
      const landing = s.consumeLanding()!;
      expect(landing.airTricks).toEqual([id]);
      expect(judgeLanding(landing.snapshot).clean).toBe(true);
    }
  });

  it('turns a grind into a bluntslide once', () => {
    const s = new Skater(makeWorld(), { x: 0, y: 0.9, z: 0 });
    s.setGrinding('fifty_fifty');
    s.pressMove(false, 0);
    s.pressMove(false, 0);
    expect(s.grindType).toBe('bluntslide');
    expect(s.consumeStarted()).toEqual(['bluntslide']);
  });

  it('adds turns to a flip with J, up to three, and they take longer', () => {
    const flips = (extra: number) => {
      const world = makeWorld();
      const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
      ride(world, s, 90);
      s.startFlip('kickflip', 7.5);
      let n = 0, last = 0;
      while (s.isAirborne) {
        step(world, s);
        if (n < extra && s.trickProgress > 0.25 && s.addFlipTurn()) n++;
        else if (n === 0) expect(s.trickProgress === 0 || s.trickProgress >= last).toBe(true);
        last = s.trickProgress;
      }
      const l = s.consumeLanding()!;
      return { tricks: l.airTricks, clean: judgeLanding(l.snapshot).clean };
    };
    expect(flips(0)).toEqual({ tricks: ['kickflip'], clean: true });
    expect(flips(1)).toEqual({ tricks: ['kickflip_2'], clean: true });
    // Three on the flat is greedy
    expect(flips(2)).toEqual({ tricks: ['kickflip_3'], clean: false });
  });

  it('forgets everything about a move after a bail', () => {
    const world = makeWorld();
    const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
    ride(world, s, 60);
    s.pressMove(false, 0);
    s.clearHeld();
    for (let i = 0; i < 10; i++) step(world, s);
    expect(s.trick).toBe('none');
    expect(s.consumeMove()).toBeNull();
  });
});
