import { describe, it, expect } from 'vitest';
import * as CANNON from 'cannon-es';
import { Skater, type SkaterInput } from '@/player/Skater';
import { TrickSystem } from '@/player/TrickSystem';
import { CityTricks } from '@/player/city/CityTricks';
import { ChallengeManager } from '@/progression/ChallengeManager';
import { CHALLENGES } from '@/progression/challenges';
import { DT, at, makeTraffic, roomTo, untilFast } from './street';

const still: SkaterInput = { forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };

/** The real skater, traffic and combo, in the order main runs them */
function street() {
  const world = new CANNON.World(), ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
  ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
  world.addBody(ground);
  const traffic = makeTraffic(world), skater = new Skater(world), tricks = new TrickSystem(), city = new CityTricks(skater, tricks);
  city.traffic = traffic;
  const step = (keys: { hold?: boolean; pop?: boolean; input?: Partial<SkaterInput> } = {}) => {
    const settled = skater.isGrounded, n = city.needle ?? 0;
    skater.update(DT, { ...still, ollieHeld: !!keys.pop, ...keys.input });
    const s = city.ride(DT, { hold: !!keys.hold, pop: !!keys.pop, left: n > 0.05, right: n < -0.05 }, settled, []);
    skater.consumeLanding();
    traffic.update(DT, [skater.feet]);
    if (traffic.push(skater.body.position, skater.feet.y, 0.32)) city.touched();
    return s;
  };
  const put = (across: number, along: number, back = false) => {
    const v = untilFast(traffic), p = at(v, across, along);
    skater.reset({ ...p, y: 0 }, v.yaw + (back ? Math.PI : 0));
    return v;
  };
  return { traffic, skater, tricks, city, step, put };
}

describe('the street in the combo', () => {
  it('a lift into another part of town is a trick, and riding in is not', () => {
    const { tricks, city, step, put } = street();
    put(0, -7);
    city.arrived('Skate Park');
    expect(tricks.consumeLanded()).toEqual([]);
    step({ hold: true });
    tricks.consumeLanded();
    city.arrived('Skate Park');
    expect(tricks.consumeLanded().map((t) => [t.name, t.points])).toEqual([['Lift to Skate Park', 1000]]);
  });

  it('a tow is a trick that keeps earning, at the speed of the vehicle', () => {
    const { skater, tricks, step, put } = street(), bus = put(0, -7);
    expect(step({ hold: true }).grabbed).toBe(true);
    expect(tricks.consumeLanded().map((t) => t.points)).toEqual([250]);
    for (let i = 0; i < 60; i++) step({ hold: true });
    const early = tricks.comboScore;
    expect(tricks.comboChain).toEqual(['Fare Dodge']);
    for (let i = 0; i < 60; i++) step({ hold: true });
    expect(tricks.comboScore).toBeGreaterThan(early + 50);
    expect(skater.speed).toBeCloseTo(bus.speed, 0);
    expect(skater.isGrounded).toBe(true);
  });

  it('slings the rider past the vehicle, faster than it goes, without a wall in the face or a near miss', () => {
    const { skater, tricks, step, put } = street(), bus = put(0, -7);
    for (let i = 0; i < 240; i++) step({ hold: true });
    for (let i = 0; i < 30; i++) step({ hold: true, pop: true });
    expect(step({ hold: true }).slung).toBe(true);
    expect(skater.towing).toBe(false);
    expect(skater.isAirborne).toBe(true);
    const speed = skater.speed;
    expect(speed).toBeGreaterThan(bus.speed + 5);
    let nearest = Infinity;
    for (let i = 0; i < 90; i++) { step({ hold: true }); nearest = Math.min(nearest, roomTo(bus, skater.feet)); }
    expect(skater.consumeWallHit()).toBeNull();
    expect(skater.towing).toBe(false);
    expect(skater.speed).toBeGreaterThan(speed * 0.85);
    expect(nearest).toBeGreaterThan(0.32);
    expect(tricks.comboChain).toEqual(['Fare Dodge']);
  });

  it('ends at once on a fall, a retry or a menu, and the vehicle forgets the rider', () => {
    for (const end of ['forget', 'letGo', 'reset'] as const) {
      const { skater, city, traffic, step, put } = street(), bus = put(0, -7);
      for (let i = 0; i < 30; i++) step({ hold: true });
      if (end === 'reset') skater.reset({ x: 0, y: 0, z: 0 }, 0);
      else city[end]();
      expect(skater.towing).toBe(false);
      if (end === 'reset') step({ hold: true });
      expect(city.needle).toBeNull();
      expect(traffic.push(at(bus, 0, 0), 0, 0.32)).not.toBeNull();
      const was = { ...skater.feet };
      step();
      expect(Math.hypot(skater.feet.x - was.x, skater.feet.z - was.z)).toBeLessThan(0.3);
    }
  });

  it('manuals, K and pushes do nothing on the bumper', () => {
    const { skater, step, put } = street();
    put(0, -7);
    for (let i = 0; i < 30; i++) step({ hold: true });
    skater.pressShift('manual');
    skater.pressMove(true, 0);
    step({ hold: true, input: { forward: true } });
    expect(skater.manualTrick).toBeNull();
    expect(skater.consumeStarted()).toEqual([]);
    expect(skater.towing).toBe(true);
  });

  it('riding past the real bus is a near miss that a goal counts', () => {
    const { skater, tricks, step, put } = street(), bus = put(-1.25 - 0.32 - 0.5, 20, true), goals = new ChallengeManager(CHALLENGES);
    for (let i = 0; i < 180; i++) step({ input: { forward: i < 60 } });
    expect(roomTo(bus, skater.feet)).toBeGreaterThan(5);
    const landed = tricks.consumeLanded();
    expect(landed.map((t) => t.name)).toEqual(['Mirror Check']);
    for (const id of landed[0].ids) goals.onTrickLanded(id);
    expect(goals.getProgress('street_near_miss_5')).toBe(1);
  });
});

it('every downtown street goal can be met by a trick this game lands', () => {
  const made = ['near_miss', 'skitch', 'skitch_corner'];
  expect(CHALLENGES.filter((c) => made.includes(c.trickName ?? '')).map((c) => c.zone)).toEqual(['street', 'street', 'street']);
});
