import { describe, it, expect } from 'vitest';
import { ManualBalance } from '@/player/tricks/ManualBalance';

const still = () => 0.5; // no noise

describe('ManualBalance', () => {
  it('drifts away from centre on its own and fails without input', () => {
    const b = new ManualBalance(still);
    b.nudge(0.05);
    let failed = false;
    for (let i = 0; i < 600 && !failed; i++) failed = b.update(1 / 60, 0);
    expect(failed).toBe(true);
  });

  it('can be held by leaning against the drift', () => {
    const b = new ManualBalance(still);
    b.nudge(0.05);
    for (let i = 0; i < 300; i++) {
      expect(b.update(1 / 60, b.value > 0 ? -1 : 1)).toBe(false);
    }
  });

  it('gets less stable the longer it is held', () => {
    const drift = (warm: number) => {
      const b = new ManualBalance(still);
      for (let i = 0; i < warm * 60; i++) b.update(1 / 60, b.value > 0 ? -1 : 1);
      b.reset(0.1);
      b.update(0.1, 0);
      return Math.abs(b.value) - 0.1;
    };
    expect(drift(4)).toBeGreaterThan(drift(0));
  });

  it('gives a player with no balancing at all about three seconds', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let run = 0; run < 50; run++) {
      const b = new ManualBalance(random);
      b.start();
      let t = 0;
      while (!b.update(1 / 60, 0)) t += 1 / 60;
      expect(t).toBeGreaterThan(2);
    }
  });

  it('is harder after earlier manuals in the same combo', () => {
    const lasts = (level: number) => {
      const b = new ManualBalance(() => 0.9);
      b.start(level);
      let t = 0;
      while (!b.update(1 / 60, 0)) t += 1 / 60;
      return t;
    };
    expect(lasts(1)).toBeLessThan(lasts(0));
    expect(lasts(3)).toBeLessThan(lasts(1));
    expect(lasts(3)).toBeGreaterThan(lasts(0) * 0.5);
  });

  it('can be held for six seconds with slow human reactions', () => {
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let run = 0; run < 50; run++) {
      const b = new ManualBalance(random);
      b.start();
      const seen: number[] = [];
      for (let i = 0; i < 360; i++) {
        seen.push(b.value);
        const v = seen[Math.max(0, seen.length - 22)]; // about 350 ms ago
        expect(b.update(1 / 60, v > 0.2 ? -1 : v < -0.2 ? 1 : 0)).toBe(false);
      }
    }
  });
});
