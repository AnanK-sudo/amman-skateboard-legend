import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { LocalLeaderboardStore } from '@/progression/boards/LocalLeaderboardStore';
import { BOARD_SIZE, type BoardKey, type Entry } from '@/progression/boards/types';

const board = (more: Partial<BoardKey> = {}): BoardKey => ({ zone: 'street', mode: 'run', period: 'all', rules: 1, ...more });
const NOW = Date.parse('2026-12-25T12:00:00Z');
let n = 0;
const entry = (score: number, more: Partial<Entry> = {}): Entry => ({ id: `e${n++}`, name: 'ANAN', rider: 'teta', score, bestCombo: 1, tricks: 1, bails: 0, date: NOW, ...more });

describe('LocalLeaderboardStore', () => {
  let now = NOW;
  const make = (house?: ConstructorParameters<typeof LocalLeaderboardStore>[0]) => new LocalLeaderboardStore(house, () => new Date(now));
  beforeEach(() => { localStorage.clear(); now = NOW; });
  afterEach(() => vi.restoreAllMocks());

  it('ranks best first and says what the best was before', async () => {
    const s = make();
    expect(await s.submit(board(), entry(500))).toEqual({ rank: 1, total: 1, best: 0 });
    expect(await s.submit(board(), entry(300))).toEqual({ rank: 2, total: 2, best: 500 });
    expect(await s.submit(board(), entry(900))).toEqual({ rank: 1, total: 3, best: 500 });
    expect((await s.top(board(), 2)).map((r) => [r.rank, r.score, r.mine])).toEqual([[1, 900, true], [2, 500, true]]);
  });

  it('puts an equal score below the one that was there first', async () => {
    const s = make(), first = entry(500);
    await s.submit(board(), first);
    expect((await s.submit(board(), entry(500))).rank).toBe(2);
    expect((await s.top(board(), 1))[0].id).toBe(first.id);
  });

  it('keeps ten, and tells the eleventh it is not on the board', async () => {
    const s = make();
    for (let i = 1; i <= BOARD_SIZE; i++) await s.submit(board(), entry(i * 100));
    expect((await s.submit(board(), entry(50))).rank).toBeGreaterThan(BOARD_SIZE);
    await s.submit(board(), entry(5000));
    const rows = await s.top(board(), 99);
    expect(rows).toHaveLength(BOARD_SIZE);
    expect(rows[rows.length - 1].score).toBe(200);
  });

  it('keeps zones, modes, periods and rules apart', async () => {
    const s = make();
    await s.submit(board(), entry(500));
    for (const other of [{ zone: 'old_amman' }, { mode: 'combo' }, { period: 'week' }, { rules: 2 }] as Partial<BoardKey>[]) expect(await s.top(board(other), 10)).toEqual([]);
  });

  it('starts today over at midnight in Amman and the week on Sunday', async () => {
    const s = make(), day = board({ period: 'day' }), week = board({ period: 'week' });
    now = Date.parse('2026-12-25T20:59:00Z');
    await s.submit(day, entry(500, { date: now }));
    await s.submit(week, entry(500, { date: now }));
    expect(await s.top(day, 10)).toHaveLength(1);
    now = Date.parse('2026-12-25T21:00:00Z');
    expect(await s.top(day, 10)).toEqual([]);
    expect(await s.top(week, 10)).toHaveLength(1);
    now = Date.parse('2026-12-26T21:00:00Z');
    expect(await s.top(week, 10)).toEqual([]);
  });

  it('a run from yesterday never lands on, or wipes, the board of today', async () => {
    const s = make(), day = board({ period: 'day' }), yesterday = NOW - 86_400_000;
    await s.submit(day, entry(500));
    await s.submit(day, entry(900, { date: yesterday }));
    expect((await s.top(day, 10)).map((r) => r.score)).toEqual([500]);
  });

  it('replaces an entry sent again: renamed, or better, never worse', async () => {
    const s = make(), e = entry(500), twin = entry(500);
    await s.submit(board(), e);
    await s.submit(board(), twin);
    expect(await s.submit(board(), { ...e, name: 'JABAL' })).toEqual({ rank: 1, total: 2, best: 500 });
    await s.submit(board(), { ...e, score: 100 });
    const rows = await s.top(board(), 10);
    expect(rows.map((r) => [r.name, r.score])).toEqual([['JABAL', 500], ['ANAN', 500]]);
  });

  it('gives the rows around an entry, also at the ends', async () => {
    const s = make(), all = [100, 200, 300, 400, 500].map((x) => entry(x));
    for (const e of all) await s.submit(board(), e);
    const scores = async (e: Entry, count: number) => (await s.around(board(), e.id, count)).map((r) => r.score);
    expect(await scores(all[2], 3)).toEqual([400, 300, 200]);
    expect(await scores(all[4], 3)).toEqual([500, 400, 300]);
    expect(await scores(all[0], 3)).toEqual([300, 200, 100]);
    expect(await scores(all[0], 50)).toHaveLength(5);
    expect(await s.around(board(), 'nobody', 3)).toEqual([]);
  });

  it('mixes house scores in, marks them, and never saves them', async () => {
    const s = make(() => [entry(1000, { id: 'house-jiddo', name: 'Jiddo' })]);
    expect(await s.submit(board(), entry(500))).toEqual({ rank: 2, total: 2, best: 0 });
    expect((await s.top(board(), 10)).map((r) => [r.name, r.house, r.mine])).toEqual([['Jiddo', true, false], ['ANAN', false, true]]);
    expect(JSON.stringify({ ...localStorage })).not.toContain('Jiddo');
  });

  it('is still there after a reload, and sees what another tab saved', async () => {
    const a = make(), b = make();
    await a.submit(board(), entry(500));
    await b.submit(board(), entry(700));
    expect((await a.top(board(), 10)).map((r) => r.score)).toEqual([700, 500]);
    expect(await make().top(board(), 10)).toHaveLength(2);
  });

  it('reads past rubbish and keeps what is good', async () => {
    const good = entry(500);
    for (const raw of ['{', 'null', '[]', '7', '{"street/run/all/1":null}', '{"street/run/all/1":{"stamp":"all","entries":5}}']) {
      localStorage.setItem('anan_skate_boards', raw);
      expect(await make().top(board(), 10)).toEqual([]);
    }
    const bad = [null, 4, {}, { ...good, score: '9' }, { ...good, score: -5 }, { ...good, score: 1e400 }, { ...good, name: '<>' }, { ...good, date: 1e17 }];
    localStorage.setItem('anan_skate_boards', JSON.stringify({ 'street/run/all/1': { stamp: 'all', entries: [...bad, good] } }));
    expect((await make().top(board(), 10)).map((r) => r.score)).toEqual([500]);
  });

  it('works without storage for as long as the page is open', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    const s = make();
    await s.submit(board(), entry(500));
    await s.submit(board(), entry(600));
    expect(await s.top(board(), 10)).toHaveLength(2);
  });

  it('a full storage loses nothing while the page is open', async () => {
    const s = make();
    await s.submit(board(), entry(500));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    await s.submit(board(), entry(600));
    expect(await s.top(board(), 10)).toHaveLength(2);
  });
});
