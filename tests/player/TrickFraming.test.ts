import { describe, it, expect } from 'vitest';
import { TrickFraming, type FramingCue } from '@/player/TrickFraming';

const DT = 1 / 60;
const run = (f: TrickFraming, cue: FramingCue, seconds: number) => {
  for (let t = 0; t < seconds - 1e-9; t += DT) f.update(DT, cue);
  return f.value;
};

describe('TrickFraming', () => {
  it('swings in over a full 0.4 s charge', () => {
    const f = new TrickFraming();
    expect(run(f, 'charge', 0.2)).toBeCloseTo(0.5, 1);
    expect(run(f, 'charge', 0.2)).toBeCloseTo(1, 2);
  });

  it('is 75% in after a 0.3 s charge', () => {
    expect(run(new TrickFraming(), 'charge', 0.3)).toBeGreaterThan(0.72);
  });

  it('finishes a short charge within 0.3 s of the pop', () => {
    const f = new TrickFraming();
    run(f, 'charge', 0.05);
    expect(run(f, 'popped', 0.3)).toBeCloseTo(1, 2);
  });

  it('swings in gently for an air trick: full in 0.5 s', () => {
    const f = new TrickFraming();
    expect(run(f, 'air', 0.25)).toBeCloseTo(0.5, 1);
    expect(run(f, 'air', 0.25)).toBeCloseTo(1, 2);
  });

  it('swings in for a grind within 0.35 s', () => {
    expect(run(new TrickFraming(), 'grind', 0.35)).toBeCloseTo(1, 2);
  });

  it('holds while the cue stays up', () => {
    const f = new TrickFraming();
    run(f, 'popped', 1);
    expect(run(f, 'popped', 2)).toBe(1);
  });

  it('eases back out within 0.6 s, slower at the end than at the start', () => {
    const f = new TrickFraming();
    run(f, 'air', 1);
    const first = 1 - run(f, 'none', 0.1);
    const mid = run(f, 'none', 0.4);
    const before = f.value;
    const last = before - run(f, 'none', 0.1);
    expect(mid).toBeGreaterThan(0);
    expect(first).toBeGreaterThan(last);
    expect(f.value).toBeLessThan(0.02);
  });

  it('drops at once for a bail or walking', () => {
    const f = new TrickFraming();
    run(f, 'air', 1);
    expect(f.update(DT, 'off')).toBe(0);
  });

  it('never moves for a plain ride', () => {
    expect(run(new TrickFraming(), 'none', 2)).toBe(0);
  });
});
