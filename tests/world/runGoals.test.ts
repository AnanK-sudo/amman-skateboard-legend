import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Collectibles } from '@/progression/Collectibles';
import { WORD } from '@/progression/runGoals/LetterHunt';
import { ZONE_GOALS, type GoalPoint } from '@/world/zones/layouts/goals';
import { groundHit } from '@/player/physicsRays';
import { builtZone, rideLine, ZONE_BUILDERS, type Line } from './rideZone';

const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;

/** One way to each: five letters, then the tape */
const WAYS: Record<string, Line[]> = {
  skate_park: [
    { x: -1, z: 15, yaw: E, pop: 8.5 },
    { x: -7, z: 3.5, yaw: E, pop: 8.5, hold: 8.8 },
    { x: 4, z: -6, yaw: E, pop: 13 },
    { x: 7.5, y: 1.5, z: -21.5, yaw: S, pop: 7 },
    { x: -10, z: 0, yaw: W, pop: 15 },
    { x: 0, z: 35.9, yaw: E },
  ],
  street: [
    { x: -4, z: 5, yaw: W, pop: 11.5 },
    { x: 12, z: 12.5, yaw: N, pop: 15 },
    { x: -20, z: 8.4, yaw: E, pop: 7, hold: 7.3 },
    { x: 23, z: 13, yaw: N, pop: 13 },
    { x: -3, z: -38.5, yaw: E, pop: 7 },
    { x: -40, z: 11.6, yaw: E, pop: 11, hold: 11.1 },
  ],
  old_amman: [
    { x: 15.6, z: 5, yaw: N, pop: 9 },
    { x: -3, z: 2.45, yaw: E, pop: 6, hold: 6.3 },
    { x: -3, z: 0, yaw: W, pop: 19 },
    { x: 26, z: 12, yaw: W, pop: 7 },
    { x: 1.5, z: -19.5, yaw: W, pop: 4, hold: 4.2 },
    { x: 34, z: 1, yaw: S },
  ],
  wadi: [
    { x: -1, y: 1.26, z: 26, yaw: N, pop: 8 },
    { x: -31, z: -4, yaw: E, pop: 14 },
    { x: -8, z: -14, yaw: W },
    { x: 9, z: -11, yaw: E, pop: 13 },
    { x: 24.7, z: 20.5, yaw: E, pop: 9 },
    { x: 0, z: -40.2, yaw: E },
  ],
};

const bare = { instance: () => new THREE.Group() };

/** Rides the line with the game's own pick-up code; true when it was taken without a fall */
function takes(zone: string, point: GoalPoint, line: Line): boolean {
  const pieces = new Collectibles(bare, new Set(), null);
  pieces.spawn(new THREE.Scene(), [{ key: 'it', id: 'it', ...point }]);
  let got = false;
  const clean = rideLine(zone, line, (s) => (got ||= pieces.update(1 / 60, s.position) !== null));
  return got && clean;
}

const all = Object.entries(ZONE_GOALS).flatMap(([zone, g]) => [...g.letters, g.tape].map((point, i) => ({ zone, point, i, name: `${zone} ${WORD[i] ?? 'tape'} ${i + 1}` })));

describe('letters and tapes', () => {
  it('hang in every zone', () => expect(Object.keys(ZONE_GOALS).sort()).toEqual(Object.keys(ZONE_BUILDERS).sort()));

  it.each(all)('$name can be ridden to', ({ zone, point, i }) => {
    const way = WAYS[zone][i];
    // A player times it by eye, so a little early or late has to do too
    const tries = way.pop === undefined ? [way] : [0, -0.4, 0.4, -0.8, 0.8].map((d) => ({ ...way, pop: way.pop! + d, ...(way.hold === undefined ? {} : { hold: way.hold + d }) }));
    expect(tries.filter((t) => takes(zone, point, t)).length).toBeGreaterThanOrEqual(Math.min(2, tries.length));
  });

  /**
   * How near a rider's middle comes, standing on whatever is under each spot around it. The top of a rail, a ledge
   * or a bench is left out: it falls away on both sides, so being on it took a jump
   */
  const standing = ({ x, y, z }: GoalPoint, zone: string) => {
    let nearest = Infinity;
    const floor = (px: number, pz: number) => groundHit(builtZone(zone).world, px, pz, y)?.y ?? 0;
    const narrow = (px: number, pz: number, h: number) => [[0.71, 0], [0, 0.71]].some(([a, b]) => h - floor(px + a, pz + b) > 0.3 && h - floor(px - a, pz - b) > 0.3);
    for (let dx = -1.2; dx <= 1.2; dx += 0.15) for (let dz = -1.2; dz <= 1.2; dz += 0.15) {
      const under = floor(x + dx, z + dz);
      if (narrow(x + dx, z + dz, under)) continue;
      nearest = Math.min(nearest, Math.hypot(dx, under + 0.9 - y, dz));
    }
    return nearest;
  };

  it.each(all.filter(({ i }) => i < 5))('$name is not had by rolling or walking past', ({ zone, point }) => {
    expect(standing(point, zone)).toBeGreaterThan(1.2);
  });

  it.each(all)('$name hangs clear of everything solid', ({ zone, point: { x, y, z } }) => {
    const { world } = builtZone(zone);
    for (const b of world.bodies) b.updateAABB();
    // The block is about a metre across, turning
    for (const [dx, dz] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
      const top = groundHit(world, x + dx, z + dz, 20)?.y ?? 0;
      expect(top).toBeLessThan(y - 0.15);
    }
  });
});
