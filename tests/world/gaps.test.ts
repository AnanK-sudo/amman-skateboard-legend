import { describe, it, expect } from 'vitest';
import { GAPS, GapTracker } from '@/world/gaps';
import { ZONES, reachable } from './gapRuns';

describe('gaps', () => {
  it('have one id each and belong to a zone', () => {
    expect(new Set(GAPS.map((g) => g.id)).size).toBe(GAPS.length);
    for (const g of GAPS) expect(ZONES).toContain(g.zone);
  });

  it.each(GAPS.map((g) => [g.name, g] as const))('%s can be cleared with a straight run and a pop', (_name, g) => {
    expect(reachable(g)).toBe(true);
  });

  it('counts a gap once as new, and forgets the take-off after a fall', () => {
    const found = new Set<string>(), t = new GapTracker(GAPS, found);
    t.leave(0, -3); expect(t.land('street', 0, -10)).toMatchObject([{ first: true }]);
    t.leave(0, -3); expect(t.land('street', 0, -10)).toMatchObject([{ first: false }]);
    t.leave(0, -3); t.forget(); expect(t.land('street', 0, -10)).toEqual([]);
    expect(t.foundIn('street')).toBe(1);
    expect(t.foundIn('skate_park')).toBe(0);
  });
});
