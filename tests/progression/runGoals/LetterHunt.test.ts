import { describe, it, expect } from 'vitest';
import { LetterHunt, WORD } from '@/progression/runGoals/LetterHunt';
import { readGoals } from '@/progression/runGoals/goalsSave';
import { RUN_TIERS, tierOf } from '@/progression/runGoals/tiers';

const start = (zone = 'street') => {
  const save = readGoals(null), hunt = new LetterHunt(save);
  hunt.start(zone);
  return { save, hunt };
};

describe('letters in a run', () => {
  it('the two Ms and the two As are pieces of their own', () => {
    const { hunt } = start();
    expect(hunt.letter(1)).toMatchObject({ kind: 'letter', index: 1, word: false });
    expect(hunt.slots).toEqual([false, true, false, false, false]);
    expect(hunt.letter(1)).toBeNull();
    expect(hunt.letter(2)).not.toBeNull();
  });

  it('all five in any order finish the goal once and for good, and the word again in the next run', () => {
    const { save, hunt } = start();
    for (const i of [4, 0, 3, 1]) expect(hunt.letter(i)).toMatchObject({ word: false });
    expect(hunt.letter(2)).toMatchObject({ word: true, first: true });
    expect(save.letters).toEqual(['street']);
    hunt.end();
    hunt.start('street');
    expect(WORD.map((_, i) => hunt.letter(i)).pop()).toMatchObject({ word: true, first: false });
    expect(save.letters).toEqual(['street']);
  });

  it('a new run starts with none, and outside a run there are none', () => {
    const { save, hunt } = start();
    hunt.letter(0);
    hunt.start('street');
    expect(hunt.slots).toEqual([false, false, false, false, false]);
    hunt.end();
    expect(hunt.slots).toBeNull();
    expect(hunt.letter(0)).toBeNull();
    expect(hunt.tape()).toBeNull();
    expect(save).toEqual(readGoals(null));
  });
});

describe('the lost tape', () => {
  it('is found once in each zone and kept', () => {
    const { save, hunt } = start();
    expect(hunt.tapeLost('street')).toBe(true);
    expect(hunt.tape()).toEqual({ kind: 'tape' });
    expect(hunt.tape()).toBeNull();
    expect(save.tapes).toEqual(['street']);
    expect(hunt.tapeLost('street')).toBe(false);
    expect(hunt.tapeLost('old_amman')).toBe(true);
  });
});

describe('score tiers', () => {
  it('climb, in every zone', () => {
    for (const [zone, [a, b, c]] of Object.entries(RUN_TIERS)) {
      expect(a < b && b < c).toBe(true);
      expect([a - 1, a, b, c - 1, c].map((s) => tierOf(zone, s))).toEqual([0, 1, 2, 2, 3]);
    }
    expect(tierOf('nowhere', 1e9)).toBe(0);
  });

  it('keep the best run, and a worse one takes nothing away', () => {
    const { save, hunt } = start(), [low, mid] = RUN_TIERS.street;
    expect(hunt.finished('street', low - 1)).toBe(false);
    expect(hunt.finished('street', mid)).toBe(true);
    expect(hunt.finished('street', low)).toBe(false);
    expect(save.tiers).toEqual({ street: 2 });
  });
});
