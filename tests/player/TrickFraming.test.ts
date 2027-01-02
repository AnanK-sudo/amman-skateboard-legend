import { describe, it, expect } from 'vitest';
import { TrickFraming, type FramingCue } from '@/player/TrickFraming';

const DT = 1 / 60;
const run = (f: TrickFraming, cue: FramingCue, seconds: number) => {
  for (let t = 0; t < seconds - 1e-9; t += DT) f.update(DT, cue);
  return f.value;
};

describe('TrickFraming', () => {
  it('is fully swung in before a full 0.4 s charge', () => {
    expect(run(new TrickFraming(), 'charge', 0.35)).toBeCloseTo(1, 2);
  });

  it('is at least 90% in after a 0.3 s charge (spec success criterion)', () => {
    expect(run(new TrickFraming(), 'charge', 0.3)).toBeGreaterThanOrEqual(0.9);
  });

  it('finishes a short charge within 0.3 s of the pop', () => {
    const f = new TrickFraming();
    run(f, 'charge', 0.05);
    expect(run(f, 'popped', 0.3)).toBeCloseTo(1, 2);
  });

  it('swings in gently for an air trick: full in 0.36 s', () => {
    const f = new TrickFraming();
    expect(run(f, 'air', 0.18)).toBeCloseTo(0.5, 1);
    expect(run(f, 'air', 0.2)).toBeCloseTo(1, 2);
  });

  it('sits half way round for a manual, and stays there', () => {
    const f = new TrickFraming();
    expect(run(f, 'manual', 0.5)).toBeCloseTo(0.5, 2);
    expect(run(f, 'manual', 2)).toBeCloseTo(0.5, 2);
  });

  it('swings in for a grind within 0.35 s', () => {
    expect(run(new TrickFraming(), 'grind', 0.35)).toBeCloseTo(0.62, 2);
  });

  it('comes back to the grind side from a flip onto the rail', () => {
    const f = new TrickFraming();
    run(f, 'popped', 1);
    expect(run(f, 'grind', 0.6)).toBeCloseTo(0.62, 2);
  });

  it('waits half way round between the tricks of a combo, and goes back once it is banked', () => {
    const f = new TrickFraming();
    run(f, 'popped', 1);
    for (let i = 0; i < 120; i++) f.update(DT, 'none', true);
    expect(f.value).toBeCloseTo(0.5, 2);
    expect(run(f, 'none', 0.8)).toBe(0);
  });

  it('does not swing out for a combo that never left the back view', () => {
    const f = new TrickFraming();
    for (let i = 0; i < 60; i++) f.update(DT, 'none', true);
    expect(f.value).toBe(0);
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

  it('stays behind when tricks may not move the camera', () => {
    const f = new TrickFraming();
    f.on = false;
    expect(run(f, 'popped', 1)).toBe(0);
  });
});
