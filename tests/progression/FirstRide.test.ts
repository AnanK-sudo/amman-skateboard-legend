import { afterEach, describe, expect, it } from 'vitest';
import { FIRST_RIDE, FirstRide, LESSON_START, RING } from '@/progression/FirstRide';
import { groundHit } from '@/player/physicsRays';
import { builtZone } from '../world/rideZone';

afterEach(() => localStorage.clear());

const AWAY = { x: 150, z: 20 };
/** Long enough for the breath between two steps */
const rest = (r: FirstRide) => { for (let i = 0; i < 10; i++) r.update(0.1, AWAY, false); };

describe('FirstRide', () => {
  it('goes through every step, each by what it asks for', () => {
    const did = new Set<string>(), ride = new FirstRide(did, false);
    for (const [i, step] of FIRST_RIDE.entries()) {
      rest(ride);
      expect(ride.now).toBe(step);
      if (step.did) did.add(step.did);
      const at = step.over ?? (step.reach ? step.at! : AWAY);
      expect(ride.update(0.1, at, step.over !== undefined)).toBe(i === FIRST_RIDE.length - 1 ? 'finished' : 'done');
    }
    expect(ride.active).toBe(false);
    expect(ride.managed).toBe(FIRST_RIDE.length);
    expect(new FirstRide(new Set(), false).active).toBe(false);
  });

  it('does not count what was done before it was asked for', () => {
    const did = new Set(['push', 'grind', 'combo']), ride = new FirstRide(did, false, [{ keys: 'a', thumbs: 'a', did: 'push' }, { keys: 'b', thumbs: 'b', did: 'combo' }]);
    expect(ride.update(0.1, AWAY, false)).toBe('done');
    rest(ride);
    expect(ride.now?.keys).toBe('b');
    did.add('combo');
    expect(ride.update(0.1, AWAY, false)).toBe('finished');
  });

  it('moves on from a step nobody manages, and does not call it done', () => {
    const ride = new FirstRide(new Set(), false);
    let news: string | null = null, seconds = 0;
    while (!news && seconds < 200) { news = ride.update(0.5, AWAY, false); seconds += 0.5; }
    expect(news).toBe('passed');
    expect(seconds).toBeGreaterThan(60);
    expect(ride.managed).toBe(0);
  });

  it('leaves who has skated before alone, until they ask', () => {
    const ride = new FirstRide(new Set(), true);
    expect(ride.active).toBe(false);
    ride.restart();
    expect(ride.active).toBe(true);
    ride.skip();
    expect(ride.active).toBe(false);
  });

  it('marks places that stand on open, level ground', () => {
    const { world } = builtZone('skate_park'), height = (x: number, z: number) => groundHit(world, x - 150, z + 7.5, 3)?.y ?? -1;
    for (const p of [LESSON_START, ...FIRST_RIDE.flatMap((s) => (s.at ? [s.at] : []))]) {
      expect(Math.abs(height(p.x, p.z))).toBeLessThan(0.1);
      expect(Math.hypot(p.x - 150, p.z + 7.5)).toBeLessThan(42 - RING);
    }
    // The ramp is between its ring and the place to fly over
    const ramp = FIRST_RIDE.find((s) => s.over)!;
    const between = Array.from({ length: 41 }, (_, i) => height(ramp.at!.x + ((ramp.over!.x - ramp.at!.x) * i) / 40, ramp.over!.z));
    expect(Math.max(...between)).toBeGreaterThan(1);
  });
});
