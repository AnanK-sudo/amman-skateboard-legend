import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalLeaderboardStore } from '@/progression/boards/LocalLeaderboardStore';
import { RunBoards, boardKey } from '@/progression/boards/RunBoards';
import { SharedLeaderboardStore } from '@/progression/boards/SharedLeaderboardStore';
import type { Entry } from '@/progression/boards/types';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const HOUSE: Entry = { id: 'house-jiddo', name: 'Jiddo', rider: 'jiddo', score: 5000, bestCombo: 0, tricks: 0, bails: 0, date: 0 };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const shared = (name: string, score: number, mine = false) => ({ name, rider: 'teta', score, bestCombo: 0, tricks: 0, bails: 0, date: NOW, mine });
const standing = (period: string, over: object = {}) => ({ period, stamp: 'all', improved: true, rank: 1, total: 1, above: null, ...over });
const result = (score: number) => ({ score, bestCombo: score, tricks: 3, bails: 1 });
const ALL = boardKey('street', 'run', 'all');

describe('SharedLeaderboardStore', () => {
  let asked: Record<string, unknown>[], answer: (b: Record<string, unknown>) => Response | Promise<Response>, boards: RunBoards;
  const ops = () => asked.map((a) => a.op);
  const reply = (standings: object[], rows: object[] = [], me: object | null = null) => (b: Record<string, unknown>) =>
    json(b.op === 'start' ? { ticket: 't.1' } : b.op === 'submit' ? { name: b.name, standings } : b.op === 'board' ? { stamp: 'all', rows, me } : { name: b.name });
  beforeEach(() => {
    localStorage.clear();
    asked = [];
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => { const b = JSON.parse(init.body); asked.push(b); return answer(b); });
    const house = () => [HOUSE], clock = () => new Date(NOW);
    boards = new RunBoards(new SharedLeaderboardStore(new LocalLeaderboardStore(house, clock), house, '/api/boards', () => NOW), clock);
    boards.tag.set('ANAN');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('sends a run once for its three boards, with the ticket from its start', async () => {
    answer = reply(['all', 'week', 'day'].map((p) => standing(p, { rank: 3, above: { name: 'TETA', score: 6000 } })));
    boards.begin('street');
    expect(await boards.finish(result(4500), 'teta')).toEqual({ made: { period: 'all', rank: 4 }, ahead: { name: 'Jiddo', mine: false, points: 500 }, before: { run: 0, combo: 0 } });
    expect(ops().sort()).toEqual(['board', 'start', 'submit']);
    expect(asked.find((a) => a.op === 'submit')).toMatchObject({ ticket: 't.1', name: 'ANAN', rider: 'teta', score: 4500, rules: 1 });
    expect(new Set(asked.map((a) => a.player)).size).toBe(1);
  });

  it('names the nearest one above, a person or a house score', async () => {
    answer = reply([standing('all', { rank: 2, above: { name: 'TETA', score: 4600 } })]);
    boards.begin('street');
    expect((await boards.finish(result(4500), 'teta')).ahead).toEqual({ name: 'TETA', mine: false, points: 100 });
  });

  it('gives the place where it stands best when it is far down, and none when a better one stands', async () => {
    answer = reply([standing('all', { rank: 80 }), standing('week', { rank: 40 }), standing('day', { rank: 12 })]);
    boards.begin('street');
    expect((await boards.finish(result(4500), 'teta')).made).toEqual({ period: 'day', rank: 13 });
    answer = reply(['all', 'week', 'day'].map((p) => standing(p, { improved: false })));
    boards.begin('street');
    expect(await boards.finish(result(4000), 'teta')).toMatchObject({ made: null, before: { run: 4500 } });
  });

  it('mixes in the house scores and puts your own row last when it is further down', async () => {
    answer = reply([], [shared('TETA', 9000), shared('LAYLA', 5000), shared('OMAR', 40)], { ...shared('ANAN', 30, true), rank: 25 });
    const rows = await boards.store.top(ALL, 3);
    expect(rows.map((r) => [r.rank, r.name, r.mine, r.house])).toEqual([[1, 'TETA', false, false], [2, 'Jiddo', false, true], [3, 'LAYLA', false, false], [26, 'ANAN', true, false]]);
    expect(boards.store.shared).toBe(true);
  });

  it('changes a tag without sending the score again', async () => {
    answer = reply([standing('all'), standing('week'), standing('day')]);
    boards.begin('street');
    await boards.finish(result(4500), 'teta');
    asked = [];
    expect(await boards.rename('jabal')).toBe('JABAL');
    expect(asked).toMatchObject([{ op: 'rename', name: 'JABAL' }]);
  });

  it('uses one ticket for the combos of a sitting and one for each shift', async () => {
    answer = reply([standing('all'), standing('week'), standing('day')]);
    await boards.combo('street', 500, 3, 'teta');
    await boards.combo('street', 900, 3, 'teta');
    await boards.combo('street', 700, 3, 'teta');
    expect(ops()).toEqual(['start', 'submit', 'submit']);
    asked = [];
    boards.startShift();
    await boards.shift(31.25, 12, 3, 'teta');
    expect(asked).toMatchObject([{ op: 'start', mode: 'shift', zone: 'town' }, { op: 'submit', score: 3125, tricks: 12 }]);
  });

  it('keeps old bests in this browser', async () => {
    answer = reply([]);
    await boards.importBests(['street'], () => ({ bestRun: 700, bestCombo: 300 }));
    await boards.importShift(20, 9);
    expect(asked).toEqual([]);
    expect(await boards.record('street')).toMatchObject({ run: 700, combo: 300 });
  });

  it('falls back to this browser when there is no server, and stops asking', async () => {
    answer = () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } });
    boards.begin('street');
    expect((await boards.finish(result(6000), 'teta')).made).toEqual({ period: 'all', rank: 1 });
    asked = [];
    expect((await boards.store.top(ALL, 10)).map((r) => r.name)).toEqual(['ANAN', 'Jiddo']);
    expect([asked.length, boards.store.shared]).toEqual([0, false]);
  });

  it('tries a lost score once more, and asks again later after a bad moment', async () => {
    vi.useFakeTimers();
    let down = 1;
    const fine = reply([standing('all'), standing('week'), standing('day')]);
    answer = (b) => { if (b.op === 'submit' && down-- > 0) throw new TypeError('network'); return fine(b); };
    boards.begin('street');
    const placed = boards.finish(result(6000), 'teta');
    await vi.runAllTimersAsync();
    expect((await placed).made).toEqual({ period: 'all', rank: 1 });
    expect(ops().filter((o) => o === 'submit')).toHaveLength(2);
    answer = () => json({ error: 'failed' }, 500);
    await boards.store.top(ALL, 10);
    expect(boards.store.shared).toBe(false);
    answer = fine;
    await boards.store.top(ALL, 10);
    expect(boards.store.shared).toBe(true);
  });

  it('does not wait for ever', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_u: string, init: { signal: AbortSignal }) => new Promise((_, no) => init.signal.addEventListener('abort', () => no(new Error('stopped')))));
    const rows = boards.store.top(ALL, 10);
    await vi.advanceTimersByTimeAsync(4100);
    expect((await rows).map((r) => r.name)).toEqual(['Jiddo']);
  });
});
