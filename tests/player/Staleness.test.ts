import { describe, it, expect } from 'vitest';
import { Staleness } from '@/player/Staleness';

describe('Staleness', () => {
  it('wears a trick down step by step to a floor', () => {
    const s = new Staleness(), worth: number[] = [];
    for (let i = 0; i < 7; i++) { worth.push(s.factor('kickflip')); s.landed('kickflip'); }
    expect(worth[0]).toBe(1);
    for (let i = 1; i < 5; i++) expect(worth[i]).toBeLessThan(worth[i - 1]);
    expect(worth[4]).toBeGreaterThan(0);
    expect(worth[6]).toBe(worth[4]);
    expect(s.factor('heelflip')).toBe(1);
  });

  it('recovers with different tricks, not with one other trick over and over', () => {
    const s = new Staleness();
    s.landed('kickflip');
    s.landed('kickflip');
    const worn = s.factor('kickflip');
    for (let i = 0; i < 10; i++) s.landed('heelflip');
    expect(s.factor('kickflip')).toBe(worn);
    for (const id of ['indy', 'smith', 'tre_flip']) s.landed(id);
    expect(s.factor('kickflip')).toBeGreaterThan(worn);
    for (const id of ['indy', 'smith', 'tre_flip', 'melon']) s.landed(id);
    expect(s.factor('kickflip')).toBe(1);
  });

  it('keeps five tricks in rotation fresh, and lets two in turn go stale', () => {
    const five = new Staleness(), two = new Staleness();
    for (let i = 0; i < 50; i++) { five.landed(`t${i % 5}`); two.landed(`t${i % 2}`); }
    for (let i = 0; i < 5; i++) { expect(five.factor(`t${i}`)).toBe(1); five.landed(`t${i}`); }
    expect(two.factor('t0')).toBeLessThan(0.5);
  });

  it('forgets everything on a new run', () => {
    const s = new Staleness();
    s.landed('kickflip');
    s.reset();
    expect(s.factor('kickflip')).toBe(1);
  });
});
