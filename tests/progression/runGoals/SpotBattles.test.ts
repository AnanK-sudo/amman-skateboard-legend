import { describe, it, expect } from 'vitest';
import { SpotBattles } from '@/progression/runGoals/SpotBattles';
import { TrickSystem } from '@/player/TrickSystem';
import type { SpotDef } from '@/world/spots';

const box: SpotDef = { id: 'box', zone: 'z', name: 'The Box', area: [0, 10, 0, 10], holder: 'teta', score: 1000 };
const rail: SpotDef = { id: 'rail', zone: 'z', name: 'The Rail', area: [20, 30, 0, 10], holder: 'punk', score: 500 };

/** The real trick system, with every landing reported where it happened, as main does */
function session(best: Record<string, number> = {}) {
  const spots = new SpotBattles(best, [box, rail]), tricks = new TrickSystem();
  const land = (x: number, id: string, points: number) => {
    tricks.landTrick(id, { points });
    for (const t of tricks.consumeLanded()) spots.land(spots.at('z', x, 5), t);
  };
  // Every combo starts with fresh tricks here: what a worn one is worth is not the spot's business
  const bank = () => { tricks.cashOut(); tricks.startOver(); return spots.bank(); };
  return { best, spots, tricks, land, bank };
}

describe('spot battles', () => {
  it('a combo done inside is worth what the combo is worth', () => {
    const { spots, tricks, land } = session();
    land(5, 'kickflip', 300);
    land(5, 'fifty_fifty', 500);
    expect(spots.running(box)).toBe(1600);
    expect(spots.running(box)).toBe(tricks.comboScore);
  });

  it('beating the score takes the spot, and later only a better one counts', () => {
    const { best, spots, land, bank } = session();
    land(5, 'kickflip', 300); land(5, 'fifty_fifty', 500);
    expect(spots.owned(box)).toBe(false);
    expect(bank()).toEqual([{ spot: box, score: 1600, kind: 'taken' }]);
    expect(spots.owned(box)).toBe(true);
    land(5, 'kickflip', 1500);
    expect(bank()).toEqual([]);
    land(5, 'kickflip', 1700);
    expect(bank()).toEqual([{ spot: box, score: 1700, kind: 'raised' }]);
    expect(best).toEqual({ box: 1700 });
  });

  it('a score that only equals the holder does not take it, but is remembered', () => {
    const { best, spots, land, bank } = session();
    land(5, 'kickflip', 1000);
    expect(bank()).toEqual([]);
    expect(spots.owned(box)).toBe(false);
    expect(best).toEqual({ box: 1000 });
  });

  it('tricks outside count for nothing, neither points nor multiplier, and leaving loses nothing', () => {
    const { spots, land, bank } = session();
    land(15, 'heelflip', 5000);
    land(5, 'kickflip', 300);
    land(15, 'ollie', 5000);
    expect(spots.running(box)).toBe(300);
    land(5, 'fifty_fifty', 500);
    land(15, 'manual', 100);
    expect(bank()).toEqual([{ spot: box, score: 1600, kind: 'taken' }]);
  });

  it('one long combo can take two spots, each on its own tricks', () => {
    const { land, bank } = session();
    land(5, 'kickflip', 1100);
    land(25, 'fifty_fifty', 600);
    expect(bank().map((r) => [r.spot.id, r.score])).toEqual([['box', 1100], ['rail', 600]]);
  });

  it('a grind begun inside keeps earning to its end', () => {
    const { spots, tricks, land } = session();
    land(25, 'fifty_fifty', 500);
    tricks.extend(240.4);
    expect(spots.running(rail)).toBe(740);
  });

  it('a bail loses it, and nothing is carried into the next combo', () => {
    const { spots, land, bank, best } = session();
    land(5, 'kickflip', 9000);
    spots.drop();
    expect(bank()).toEqual([]);
    land(5, 'kickflip', 200);
    bank();
    expect(best).toEqual({ box: 200 });
  });
});
