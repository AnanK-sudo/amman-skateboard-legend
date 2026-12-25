import { describe, it, expect } from 'vitest';
import { StyleRank, RANKS } from '@/player/StyleRank';

/** Skates combos of tricks from a list, one trick every beat seconds and a rest between combos; returns the seconds until each rank */
function skate(s: StyleRank, tricks: [string, number][], perCombo: number, beat: number, rest: number, seconds: number): number[] {
  const reached: number[] = [];
  let i = 0, best = s.rank;
  const wait = (t: number, open: boolean) => { for (let k = 0; k < t * 60; k++) s.update(1 / 60, open); };
  for (let t = 0; t < seconds; i++) {
    const [id, points] = tricks[i % tricks.length];
    s.land(id, points);
    if (s.rank > best) { best = s.rank; reached[best] = t; }
    wait(beat, true);
    t += beat;
    if (i % perCombo !== perCombo - 1) continue;
    wait(rest, false);
    t += rest;
  }
  return reached;
}

const VARIED: [string, number][] = [['kickflip', 200], ['fifty_fifty', 500], ['manual', 100], ['tre_flip', 450], ['indy', 350], ['smith', 650], ['hardflip', 400], ['revert', 100], ['heelflip', 250], ['nosegrind', 600]];

describe('StyleRank', () => {
  it('starts at the bottom and is at C within one decent combo', () => {
    const s = new StyleRank();
    expect(s.name).toBe('D');
    skate(s, VARIED, 4, 1.5, 0, 6);
    expect(s.rank).toBeGreaterThanOrEqual(1);
    expect(s.rank).toBeLessThanOrEqual(2);
  });

  it('takes a good while of varied skating to S, and much longer to S+', () => {
    const t = skate(new StyleRank(), VARIED, 6, 1.4, 1.5, 180);
    expect(t[4]).toBeGreaterThan(20);
    expect(t[4]).toBeLessThan(75);
    expect(t[5] ?? Infinity).toBeGreaterThan(t[4] + 15);
  });

  it('has an S+ that can be reached', () => {
    expect(skate(new StyleRank(), VARIED, 12, 1.1, 1, 120)[5]).toBeLessThan(110);
  });

  it('never leaves the middle for someone who takes it slowly', () => {
    const s = new StyleRank(), t = skate(s, VARIED, 3, 2, 4, 180);
    expect(t[2]).toBeDefined();
    expect(t[4]).toBeUndefined();
  });

  it('does not lift anyone past C for one trick over and over', () => {
    const t = skate(new StyleRank(), [['kickflip', 100]], 8, 1, 1, 180);
    expect(t[2]).toBeUndefined();
  });

  it('lets no single trick skip a rank', () => {
    const s = new StyleRank();
    for (const id of ['a', 'b', 'c', 'd']) s.land(id, 1);
    s.land('amman_900', 5000);
    expect(s.rank).toBe(1);
  });

  it('drains to nothing in the end, slower while a combo is open', () => {
    const ranked = () => { const s = new StyleRank(); skate(s, VARIED, 6, 1, 0, 14); return s; };
    const idle = ranked(), linked = ranked();
    for (let i = 0; i < 60; i++) { idle.update(0.05, false); linked.update(0.05, true); }
    expect(idle.rank + idle.fill).toBeLessThan(linked.rank + linked.fill);
    for (let i = 0; i < 6000; i++) idle.update(0.05, false);
    expect([idle.rank, idle.fill]).toEqual([0, 0]);
  });

  it('loses two ranks to a bail, never below D, and everything on a new run', () => {
    const s = new StyleRank();
    while (s.rank < 3) for (const [id, p] of VARIED) s.land(id, p);
    const was = s.rank;
    s.bail();
    expect(s.rank).toBe(was - 2);
    s.bail();
    s.bail();
    expect(s.name).toBe('D');
    for (const [id, p] of VARIED) s.land(id, p);
    s.reset();
    expect([s.rank, s.fill, s.bonus, s.intensity]).toEqual([0, 0, 1, 0]);
  });

  it('pays more at every rank, half as much again at the top', () => {
    const s = new StyleRank(), bonus = [s.bonus];
    for (let i = 0; s.rank < RANKS.length - 1; i++) {
      const was = s.rank;
      s.land(VARIED[i % VARIED.length][0], 900);
      if (s.rank > was) bonus.push(s.bonus);
    }
    expect(bonus).toHaveLength(6);
    expect([...bonus].sort((a, b) => a - b)).toEqual(bonus);
    expect(new Set(bonus).size).toBe(6);
    expect(s.bonus).toBe(1.5);
    expect(s.intensity).toBe(1);
  });
});
