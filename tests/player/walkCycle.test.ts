import { describe, it, expect } from 'vitest';
import { WALK, stepLength, walkBody, walkFoot } from '@/player/anim/walkCycle';

const TAU = Math.PI * 2;

describe('walk cycle', () => {
  for (const speed of [1.6, 3]) {
    const metres = (2 * stepLength(speed)) / TAU; // travelled per radian
    const at = (p: number) => walkFoot(p, speed);

    it(`keeps the flat foot still on the ground at ${speed} m/s`, () => {
      let checked = 0;
      for (let p = 0; p < TAU; p += 0.02) {
        const a = at(p), b = at(p + 0.02);
        if (!a.planted || !b.planted || a.pitch !== 0 || b.pitch !== 0) continue;
        // Body moves forward, so the planted foot goes back by the same amount in the body frame
        expect(b.along - a.along).toBeCloseTo(-0.02 * metres, 5);
        expect(a.height).toBeCloseTo(WALK.ANKLE, 5);
        checked++;
      }
      expect(checked).toBeGreaterThan(20);
    });

    it(`swings the lifted foot forward at ${speed} m/s`, () => {
      const path = Array.from({ length: 200 }, (_, i) => at((i / 200) * TAU)).filter((f) => !f.planted);
      expect(path[path.length - 1].along - path[0].along).toBeGreaterThan(0.5);
      expect(Math.max(...path.map((f) => f.height))).toBeGreaterThan(WALK.ANKLE + 0.06);
    });

    it(`never puts the heel or ball through the ground, nor jumps, at ${speed} m/s`, () => {
      for (let p = 0; p < TAU; p += 0.02) {
        const f = at(p), g = at(p + 0.02);
        const sole = (z: number) => f.height - WALK.ANKLE * Math.cos(f.pitch) - z * Math.sin(f.pitch);
        expect(Math.min(sole(WALK.BALL), sole(-WALK.HEEL))).toBeGreaterThan(-0.012);
        expect(Math.hypot(g.along - f.along, g.height - f.height)).toBeLessThan(0.06);
      }
    });
  }

  it('lands on the heel and leaves from the ball', () => {
    expect(walkFoot(0.01, 1.6).pitch).toBeLessThan(-0.1);
    const off = Array.from({ length: 400 }, (_, i) => walkFoot((i / 400) * TAU, 1.6)).filter((f) => f.planted).pop()!;
    expect(off.pitch).toBeGreaterThan(0.4);
  });

  it('stands with both feet under the hips when stopped', () => {
    for (const p of [0, 1, 3, 5]) expect(walkFoot(p, 0)).toMatchObject({ along: 0, height: WALK.ANKLE, pitch: 0 });
  });

  it('swings each arm against its own leg', () => {
    const strike = walkBody(0, 1.6).joints; // front foot ahead
    // A negative turn about X brings a hanging arm forward
    expect(strike.frontArm![0]).toBeGreaterThan(10);
    expect(strike.backArm![0]).toBeLessThan(-10);
    expect(walkBody(Math.PI, 1.6).joints.frontArm![0]).toBeLessThan(-10);
  });

  it('carries the body lowest when both feet are down at a walk', () => {
    expect(walkBody(0, 1.6).hipDrop).toBeGreaterThan(walkBody(Math.PI / 2, 1.6).hipDrop);
  });
});
