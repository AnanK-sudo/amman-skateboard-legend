import { describe, it, expect } from 'vitest';
import { houseScores } from '@/progression/boards/house';
import { MEDAL_TARGETS } from '@/progression/boards/medals';
import { SKINS } from '@/player/skins';
import type { BoardKey } from '@/progression/boards/types';
import { addDays } from '@/progression/boards/ammanDate';

const house = houseScores(SKINS);
const board = (more: Partial<BoardKey> = {}): BoardKey => ({ zone: 'street', mode: 'run', period: 'day', rules: 1, ...more });
const DAYS = Array.from({ length: 200 }, (_, i) => addDays('2026-12-25', i));

describe('house scores', () => {
  it('are the same for the same board and day', () => {
    expect(house(board(), '2026-12-25')).toEqual(house(board(), '2026-12-25'));
    expect(house(board(), '2026-12-25')).not.toEqual(house(board(), '2026-12-26'));
  });

  it('have someone under bronze, someone for each medal, and nobody at Legend', () => {
    for (const [zone, [bronze, silver, gold, legend]] of Object.entries(MEDAL_TARGETS)) {
      for (const day of DAYS) {
        const scores = house(board({ zone }), day).map((e) => e.score);
        expect(Math.min(...scores)).toBeLessThan(bronze / 2);
        for (const [from, to] of [[bronze, silver], [silver, gold], [gold, legend]]) expect(scores.some((s) => s >= from && s < to)).toBe(true);
        expect(Math.max(...scores)).toBeLessThan(legend);
      }
    }
  });

  it('are different riders, by names that fit', () => {
    for (const day of DAYS) {
      const names = house(board(), day).map((e) => e.name);
      expect(new Set(names).size).toBe(names.length);
      expect(names.every((x) => x.length <= 8 && SKINS.some((s) => s.name === x))).toBe(true);
    }
  });

  it('ask less of a single combo than of a run', () => {
    const top = (mode: BoardKey['mode']) => Math.max(...house(board({ mode, period: 'all' }), 'all').map((e) => e.score));
    expect(top('combo')).toBeLessThan(top('run'));
  });
});
