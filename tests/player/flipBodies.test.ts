import { describe, it, expect } from 'vitest';
import { animFor, sampleTrick } from '@/player/anim/tricks';
import { AnimStateMachine, type AnimInput } from '@/player/anim/AnimStateMachine';
import { TRICK_LIST } from '@/player/tricks/catalog';
import { JOINTS } from '@/player/anim/mirror';

const FLIPS = TRICK_LIST.filter((t) => t.family === 'flip' && !t.base).map((t) => t.id);
const at = (id: string, t: number) => sampleTrick(animFor(id)!, t);

describe('A body for each flip', () => {
  it('looks different from every other flip with the board hidden', () => {
    for (const a of FLIPS) for (const b of FLIPS) {
      if (a >= b) continue;
      const p = at(a, 0.42), q = at(b, 0.42);
      const foot = Math.max(
        Math.hypot(p.frontKick[0] - q.frontKick[0], p.frontKick[1] - q.frontKick[1], p.frontLift - q.frontLift),
        Math.hypot(p.backKick[0] - q.backKick[0], p.backKick[1] - q.backKick[1], p.backLift - q.backLift));
      const joint = Math.max(...JOINTS.flatMap((j) => [0, 1, 2].map((i) => Math.abs((p.joints[j]?.[i] ?? 0) - (q.joints[j]?.[i] ?? 0)))));
      expect(foot > 0.12 || joint > 25, `${a} and ${b}`).toBe(true);
    }
  });

  it('flicks a kickflip off the heel side and a heelflip off the toe side', () => {
    expect(at('kickflip', 0.42).frontKick[1]).toBeLessThan(-0.2);
    expect(at('heelflip', 0.42).frontKick[1]).toBeGreaterThan(0.2);
  });

  it.each(FLIPS)('%s has both feet back over the board by the catch', (id) => {
    for (const t of [0.8, 0.9, 1]) {
      const s = at(id, t);
      expect(Math.hypot(...s.frontKick)).toBeLessThan(0.02);
      expect(Math.hypot(...s.backKick)).toBeLessThan(0.02);
      expect(Math.max(s.frontLift, s.backLift)).toBeLessThan(0.05);
    }
  });

  it('tucks the board higher in a big air, and not at all on the ground', () => {
    const lift = (airTuck: number, grounded = false) => new AnimStateMachine().update(1 / 60, {
      mode: 'riding', speed: 6, maxSpeed: 15, grounded, pushPhase: 'none', turn: 0, braking: false, grinding: false, grindType: null,
      bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0, trick: 'kickflip', trickProgress: 0.5, shock: 0, crouch: 0,
      manualBalance: null, stance: 'regular', airTuck,
    } satisfies AnimInput).board.lift;
    expect(lift(1)).toBeGreaterThan(lift(0) + 0.1);
    expect(lift(1, true)).toBeCloseTo(lift(0, true));
  });
});
