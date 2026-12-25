import { describe, it, expect } from 'vitest';
import { MEDAL_TARGETS, standing, type Medal } from '@/progression/boards/medals';
import { TrickSystem } from '@/player/TrickSystem';

/** Metres ground and seconds of a manual pay on top, as in main.ts */
const GRIND_METRE = 30, MANUAL_SECOND = 120;

/** One combo: trick ids, with metres or seconds after a colon */
function combo(...tricks: string[]): number {
  const s = new TrickSystem();
  for (const t of tricks) {
    const [id, held] = t.split(':');
    s.landTrick(id);
    if (held) s.extend(Number(held) * (id.includes('manual') ? MANUAL_SECOND : GRIND_METRE));
  }
  return s.cashOut();
}
const run = (...combos: number[]) => combos.reduce((a, b) => a + b, 0);
const times = (n: number, score: number) => Array<number>(n).fill(score);

/** What two minutes hold for four kinds of player */
const PLAYERS: [who: string, medal: Medal, score: number][] = [
  ['a beginner', 'bronze', run(...times(6, combo('ollie')), ...times(8, combo('kickflip')), ...times(3, combo('pop_shove_it')), ...times(5, combo('fifty_fifty:3')))],
  ['a decent player', 'silver', run(...times(4, combo('kickflip', 'fifty_fifty:5', 'heelflip')), ...times(4, combo('heelflip', 'manual:2', 'kickflip')), ...times(6, combo('tre_flip')))],
  ['a good player', 'gold', run(...times(3, combo('kickflip', 'boardslide:5', 'manual:2', 'heelflip', 'nosegrind:5')), ...times(3, combo('tre_flip', 'manual:2', 'hardflip', 'smith:5', 'varial_flip')), ...times(3, combo('backflip', 'revert', 'manual:2')))],
  ['a very good player', 'legend', run(...times(2, combo('mctwist', 'revert', 'manual:3', 'tre_flip', 'nose_manual:2', 'smith:6', 'kickflip_2', 'manual:2', 'hardflip', 'crooked:6')), combo('seven_hills', 'revert', 'manual:3', 'tre_flip', 'tailslide:6', 'nose_manual:2', 'impossible', 'nosegrind:5'))],
];

describe('medals', () => {
  it.each(PLAYERS)('%s goes home with %s', (_, medal, score) => {
    for (const zone of Object.keys(MEDAL_TARGETS)) expect([zone, score, standing(zone, score).medal]).toEqual([zone, score, medal]);
  });

  it('says how far the next one is', () => {
    const [bronze, silver, , legend] = MEDAL_TARGETS.street;
    expect(standing('street', 0)).toEqual({ medal: null, next: { medal: 'bronze', points: bronze } });
    expect(standing('street', bronze)).toEqual({ medal: 'bronze', next: { medal: 'silver', points: silver - bronze } });
    expect(standing('street', legend + 5)).toEqual({ medal: 'legend', next: null });
  });
});
