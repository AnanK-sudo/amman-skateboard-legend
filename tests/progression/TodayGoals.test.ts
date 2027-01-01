import { describe, expect, it } from 'vitest';
import { TODAY_POOL, TodayGoals, goalsOf, readToday } from '@/progression/today/TodayGoals';

const NOON = Date.parse('2027-01-02T09:00:00Z'), DAY = 86_400_000;
/** A day on which this goal is among the three */
function dayWith(id: string): number {
  for (let i = 0; i < 200; i++) if (goalsOf(new Date(NOON + i * DAY).toISOString().slice(0, 10)).some((g) => g.id === id)) return NOON + i * DAY;
  throw new Error(`${id} never comes up`);
}

describe('TodayGoals', () => {
  it('deals three a day, and every one of them comes round', () => {
    for (const g of TODAY_POOL.flat()) expect(() => dayWith(g.id)).not.toThrow();
    expect(goalsOf('2027-01-02')).toEqual(goalsOf('2027-01-02'));
    expect(goalsOf('2027-01-02')).toHaveLength(3);
  });

  it('counts a trick once however many names it has, and pays once', () => {
    const save = readToday(null), at = dayWith('flips_8'), t = new TodayGoals(save, () => at);
    const flip = { kind: 'trick', ids: ['kickflip', 'heelflip'] } as const;
    for (let i = 0; i < 7; i++) expect(t.did(flip)).toEqual([]);
    expect(t.did(flip).map((g) => g.id)).toEqual(['flips_8']);
    expect(t.did(flip)).toEqual([]);
    expect(new TodayGoals(readToday(JSON.parse(JSON.stringify(save))), () => at).list.find((g) => g.goal.id === 'flips_8')!.done).toBe(true);
  });

  it('takes the best combo, not all of them together', () => {
    const at = dayWith('links_5'), t = new TodayGoals(readToday(null), () => at), links = () => t.list.find((g) => g.goal.id === 'links_5')!;
    t.did({ kind: 'combo', score: 10, links: 3 });
    t.did({ kind: 'combo', score: 10, links: 2 });
    expect(links().progress).toBe(3);
    expect(t.did({ kind: 'combo', score: 10, links: 6 }).map((g) => g.id)).toContain('links_5');
  });

  it('starts over at midnight in Amman, and not for a clock set back', () => {
    let at = dayWith('points_8k');
    const t = new TodayGoals(readToday(null), () => at), all = () => t.list.reduce((n, g) => n + g.progress, 0);
    t.did({ kind: 'combo', score: 9000, links: 1 });
    const had = all();
    at -= 3 * DAY;
    expect(all()).toBe(had);
    at += 4 * DAY;
    expect(all()).toBe(0);
  });

  it('reads a broken save as a fresh one', () => {
    expect(readToday({ day: 3, done: 'x' })).toEqual({ day: '', done: {} });
    expect(readToday({ day: '2027-01-02', done: { a: 2, b: 'no', c: -1 } })).toEqual({ day: '2027-01-02', done: { a: 2 } });
  });
});
