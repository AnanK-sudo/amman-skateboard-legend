import { describe, it, expect } from 'vitest';
import * as CANNON from 'cannon-es';
import { Skater, type SkaterInput } from '@/player/Skater';

const still: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };

function rider() {
  const world = new CANNON.World();
  const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(ground);
  const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
  const go = (seconds: number, input: Partial<SkaterInput> = {}, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) { s.update(1 / 60, { ...still, ...input }); each?.(); }
  };
  return { s, go };
}

describe('Cruising', () => {
  it('rolls on when W is let go: most of the speed is left after five seconds', () => {
    const { s, go } = rider();
    go(2, { forward: true });
    go(0.5);
    const from = s.speed;
    go(5);
    expect(s.speed).toBeGreaterThan(from * 0.65);
    expect(s.pushing).toBe(false);
  });

  it('still comes to a stop in the end, and at once with S', () => {
    const { s, go } = rider();
    go(2, { forward: true });
    go(60);
    expect(s.speed).toBe(0);
    go(2, { forward: true });
    go(1.2, { backward: true });
    expect(s.speed).toBe(0);
  });

  it('rides out its strokes at speed: with W held, more than half the time both feet are on the board', () => {
    const { s, go } = rider();
    go(6, { forward: true });
    let pushing = 0, n = 0;
    go(12, { forward: true }, () => { n++; if (s.pushing) pushing++; });
    expect(pushing / n).toBeLessThan(0.4);
    expect(pushing).toBeGreaterThan(0);
    expect(s.speed).toBeGreaterThan(s.maxSpeed * 0.75);
  });

  it('holds a speed with nothing held, with a push now and then', () => {
    const { s, go } = rider();
    go(1.2, { forward: true });
    go(0.4);
    expect(s.toggleCruise()).toBe(true);
    const at = s.speed;
    let least = 99, most = 0, pushing = 0;
    go(40, {}, () => { least = Math.min(least, s.speed); most = Math.max(most, s.speed); if (s.pushing) pushing++; });
    expect(least).toBeGreaterThan(at * 0.75);
    expect(most).toBeLessThan(at + 4);
    expect(pushing).toBeGreaterThan(0);
    expect(pushing).toBeLessThan(40 * 60 * 0.25);
  });

  it('gets going from a standstill, and ends with S, a second press or a bail', () => {
    const { s, go } = rider();
    s.toggleCruise();
    go(4);
    expect(s.speed).toBeGreaterThan(3.5);
    go(0.1, { backward: true });
    expect(s.cruising).toBe(false);
    s.toggleCruise();
    expect(s.toggleCruise()).toBe(false);
    s.toggleCruise();
    s.clearHeld();
    expect(s.cruising).toBe(false);
  });
});
