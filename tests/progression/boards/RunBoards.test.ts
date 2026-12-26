import { describe, it, expect, beforeEach } from 'vitest';
import { RunBoards, boardKey } from '@/progression/boards/RunBoards';
import { LocalLeaderboardStore } from '@/progression/boards/LocalLeaderboardStore';
import { Rival } from '@/progression/boards/rival';
import type { Entry, Row } from '@/progression/boards/types';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const JIDDO: Entry = { id: 'house-jiddo', name: 'Jiddo', rider: 'jiddo', score: 5000, bestCombo: 0, tricks: 0, bails: 0, date: 0 };
const result = (score: number, bestCombo = score) => ({ score, bestCombo, tricks: 3, bails: 1 });
const settle = () => new Promise((r) => setTimeout(r));

describe('RunBoards', () => {
  let now = NOW, boards: RunBoards;
  const make = (house: Entry[] = []) => {
    const clock = () => new Date(now);
    return new RunBoards(new LocalLeaderboardStore((b) => (b.mode === 'combo' ? [] : house), clock), clock);
  };
  const names = async (b: RunBoards, mode: 'run' | 'combo' | 'daily' = 'run', period: 'day' | 'week' | 'all' = 'all', zone = 'street') => (await b.store.top(boardKey(zone, mode, period), 10)).map((r) => `${r.name} ${r.score}`);
  beforeEach(() => { localStorage.clear(); now = NOW; boards = make(); boards.tag.set('ANAN'); });

  it('puts a run on the day, the week and all time, and says what it beat', async () => {
    boards.begin('street');
    expect(await boards.finish(result(1000, 600), 'teta')).toEqual({ made: { period: 'all', rank: 1 }, ahead: null, before: { run: 0, combo: 0 } });
    for (const p of ['day', 'week', 'all'] as const) expect(await names(boards, 'run', p)).toEqual(['ANAN 1000']);
    boards.begin('street');
    const next = await boards.finish(result(700), 'teta');
    expect(next).toEqual({ made: { period: 'all', rank: 2 }, ahead: { name: 'ANAN', mine: true, points: 300 }, before: { run: 1000, combo: 0 } });
  });

  it('keeps shifts in piastres on one board for the town, and takes over the best of before once', async () => {
    await boards.importShift(20, 9);
    await boards.importShift(20, 9);
    await boards.shift(31.25, 12, 3, 'teta');
    await boards.shift(0, 0, 0, 'teta');
    const at = (p: 'day' | 'all') => boards.store.top(boardKey('town', 'shift', p), 10).then((r) => r.map((x) => x.score));
    expect(await at('all')).toEqual([3125, 2000]);
    expect(await at('day')).toEqual([3125]);
  });

  it('counts a run where and when it was started', async () => {
    now = Date.parse('2026-12-25T20:59:00Z');
    boards.begin('street');
    now = Date.parse('2026-12-25T21:01:00Z');
    await boards.finish(result(1000), 'teta');
    expect(await names(boards, 'run', 'day')).toEqual([]);
    expect(await names(boards)).toEqual(['ANAN 1000']);
  });

  it('puts nothing up for a run with no points', async () => {
    boards.begin('street');
    expect((await boards.finish(result(0), 'teta')).made).toBeNull();
    expect(await names(boards)).toEqual([]);
  });

  it('names the smaller board when the big one is out of reach', async () => {
    now = NOW - 30 * 86_400_000;
    for (let i = 1; i <= 10; i++) { boards.begin('street'); await boards.finish(result(i * 1000), 'teta'); }
    now = NOW;
    boards.begin('street');
    expect((await boards.finish(result(10), 'teta')).made).toEqual({ period: 'week', rank: 1 });
  });

  it('renames the run just finished and remembers the tag', async () => {
    boards.begin('street');
    await boards.finish(result(1000), 'teta');
    expect(await boards.rename('jabal')).toBe('JABAL');
    for (const p of ['day', 'week', 'all'] as const) expect(await names(boards, 'run', p)).toEqual(['JABAL 1000']);
    expect(await boards.rename('!!')).toBe('JABAL');
    expect(make().tag.value).toBe('JABAL');
  });

  it('keeps one combo a sitting, the best', async () => {
    for (const score of [300, 900, 500]) await boards.combo('street', score, 3, 'teta');
    expect(await names(boards, 'combo')).toEqual(['ANAN 900']);
    now += 86_400_000;
    await boards.combo('street', 400, 2, 'teta');
    expect(await names(boards, 'combo', 'day')).toEqual(['ANAN 400']);
    expect(await names(boards, 'combo')).toEqual(['ANAN 900', 'ANAN 400']);
  });

  it('brings old records in once, for all time only', async () => {
    const best = (zone: string) => (zone === 'street' ? { bestRun: 4200, bestCombo: 1500 } : { bestRun: 0, bestCombo: 0 });
    await boards.importBests(['street', 'old_amman'], best);
    await make().importBests(['street'], () => ({ bestRun: 9999, bestCombo: 9999 }));
    expect(await names(boards)).toEqual(['ANAN 4200']);
    expect(await names(boards, 'combo')).toEqual(['ANAN 1500']);
    expect(await names(boards, 'run', 'day')).toEqual([]);
    expect(await names(boards, 'run', 'all', 'old_amman')).toEqual([]);
    expect(await boards.record('street')).toMatchObject({ run: 4200, combo: 1500, medal: 'bronze' });
  });

  it('keeps a daily run on its own board and counts the day', async () => {
    const plan = boards.today();
    boards.begin(plan.zone, plan);
    await boards.finish(result(800), 'teta');
    expect(await names(boards, 'daily', 'day', plan.zone)).toEqual(['ANAN 800']);
    expect(await names(boards, 'run', 'all', plan.zone)).toEqual([]);
    expect(await boards.todayRecord()).toMatchObject({ best: 800, streak: 1 });
    now += 86_400_000;
    expect(await boards.todayRecord()).toMatchObject({ best: 0, streak: 1 });
  });

  it('has a rival from the first run on, and loses them with the next one', async () => {
    boards = make([JIDDO]);
    boards.begin('street');
    expect(boards.rival.line(0)).toBeNull();
    await settle();
    expect(boards.rival.line(4859)).toBe('142 to beat Jiddo');
  });

  it('a store that fails does not take the run down with it', async () => {
    const down = () => Promise.reject(new Error('down'));
    const b = new RunBoards({ shared: false, start: () => {}, mine: () => Promise.reject(new Error()), submit: down, top: down, around: down });
    b.begin('street');
    await settle();
    expect(b.rival.line(0)).toBeNull();
    await expect(b.finish(result(100), 'teta')).rejects.toThrow('down');
  });
});

describe('Rival', () => {
  const row = (name: string, score: number, mine = false) => ({ ...JIDDO, name, score, mine, house: !mine, rank: 0 }) as Row;
  const rows = [row('Punk', 9000), row('ANAN', 6000, true), row('Jiddo', 5000), row('ANAN', 3000, true), row('Bear', 1000)];

  it('goes up the board one at a time, past only the best of your own', () => {
    const r = new Rival();
    r.set(rows);
    expect(r.line(0)).toBe('1,001 to beat Bear');
    expect(r.line(1000)).toBe('1 to beat Bear');
    expect(r.line(1001)).toBe('4,000 to beat Jiddo');
    expect(r.line(5001)).toBe('1,000 to beat your best');
    expect(r.line(9001)).toBe('Top of the board');
  });

  it('tells once who was passed, the highest when it was several', () => {
    const r = new Rival();
    r.set(rows);
    expect(r.passed(500)).toBeNull();
    expect(r.passed(5500)).toBe('Jiddo');
    expect(r.passed(5600)).toBeNull();
    expect(r.passed(7000)).toBe('your best');
  });
});
