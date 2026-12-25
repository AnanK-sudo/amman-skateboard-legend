import { describe, it, expect } from 'vitest';
import * as CANNON from 'cannon-es';
import { Skater, type SkaterInput } from '@/player/Skater';
import { judgeLanding } from '@/player/LandingJudge';
import { animFor } from '@/player/anim/tricks';
import { trickFor } from '@/player/tricks/catalog';

const still: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
function rider(speed: number): { s: Skater; step: (input?: Partial<SkaterInput>) => void } {
  const world = new CANNON.World();
  const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(ground);
  const s = new Skater(world, { x: 0, y: 0.9, z: 0 });
  (s as unknown as { _speed: number })._speed = speed;
  return { s, step: (input = {}) => s.update(1 / 60, { ...still, ...input }) };
}

describe('Powerslides', () => {
  it('put the board across the way of travel, scrub speed and come back straight', () => {
    const { s, step } = rider(12), yaw = s.yaw;
    for (let i = 0; i < 30; i++) step({ backward: true, left: true });
    expect(s.spinAngle).toBeGreaterThan(1.2);
    expect(s.yaw).toBeCloseTo(yaw, 5);
    expect(s.speed).toBeGreaterThan(7);
    expect(s.speed).toBeLessThan(10);
    expect(s.consumeStarted()).toEqual(['powerslide']);
    for (let i = 0; i < 40; i++) step();
    expect(s.spinAngle).toBeCloseTo(0, 1);
    expect(s.fakie).toBe(false);
  });
  it('are not a trick when only tapped, and not there at walking pace', () => {
    const { s, step } = rider(12);
    for (let i = 0; i < 8; i++) step({ backward: true, right: true });
    for (let i = 0; i < 40; i++) step();
    expect(s.consumeStarted()).toEqual([]);
    const slow = rider(4);
    for (let i = 0; i < 10; i++) slow.step({ backward: true, left: true });
    expect(slow.s.powerslide).toBe(0);
    expect(slow.s.yaw).not.toBe(0);
  });
  it('end when the rider jumps out of one', () => {
    const { s, step } = rider(12);
    for (let i = 0; i < 20; i++) step({ backward: true, left: true, ollieHeld: true });
    step({ backward: true, left: true });
    expect(s.isAirborne).toBe(true);
    expect(s.powerslide).toBe(0);
  });
});

describe('Boneless and no comply', () => {
  for (const id of ['boneless', 'no_comply']) {
    it(`${id}: jumps off one foot and is done before landing`, () => {
      expect(animFor(id)).not.toBeNull();
      const { s, step } = rider(6);
      expect(s.startStep(id)).toBe(true);
      let landing = null;
      for (let i = 0; i < 120 && !landing; i++) { step(); landing = s.consumeLanding(); }
      expect(landing!.airTricks).toEqual([id]);
      expect(judgeLanding(landing!.snapshot).clean).toBe(true);
    });
  }
  it('are on L with a direction', () => {
    expect(trickFor('step', 'none')!.id).toBe('boneless');
    expect(trickFor('step', 'S')!.id).toBe('no_comply');
  });
  it('wait while a pop is being charged, so an early L is still a grab', () => {
    const { s, step } = rider(6);
    step({ ollieHeld: true });
    expect(s.startStep('boneless')).toBe(false);
  });
});
