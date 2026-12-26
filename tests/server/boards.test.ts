// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { BoardService } from '../../server/boards/service';
import { Limit } from '../../server/boards/limit';
import { dailyPlan } from '@/progression/boards/daily';
import type { BoardReply, SubmitReply } from '@/progression/boards/protocol';
import { RULES } from '@/progression/boards/types';

const NOON = Date.parse('2026-12-25T10:00:00Z');
const ANAN = 'a'.repeat(40), TETA = 'b'.repeat(40), JIDDO = 'c'.repeat(40);

describe('BoardService', () => {
  let db: PGlite, now: number, service: BoardService;
  const make = (key = 'key') => new BoardService(async (text, params) => (await db.query<Record<string, unknown>>(text, params)).rows, key, () => now, () => 1);
  const call = (player: string, body: object, s = service) => s.handle({ player, rules: RULES, ...body });
  const ticket = async (player: string, mode = 'run', zone = 'street') => ((await call(player, { op: 'start', mode, zone })).body as { ticket: string }).ticket;
  const score = (n: number, over: object = {}) => ({ op: 'submit', name: 'ANAN', rider: 'teta', score: n, bestCombo: n, tricks: 3, bails: 1, ...over });
  const play = async (player: string, n: number, over: object = {}, mode = 'run', zone = 'street') => {
    const t = await ticket(player, mode, zone);
    now += 125_000;
    return call(player, { ...score(n, over), ticket: t });
  };
  const standings = (r: { body: unknown }) => (r.body as SubmitReply).standings;
  const board = async (player: string, period = 'all', mode = 'run', zone = 'street') => (await call(player, { op: 'board', zone, mode, period })).body as BoardReply;

  beforeAll(async () => { db = new PGlite(); await db.waitReady; }, 60_000);
  afterAll(() => db.close());
  beforeEach(async () => { await db.exec('drop table if exists scores; drop table if exists spent;'); now = NOON; service = make(); });

  it('puts a run on three boards and says who is just above', async () => {
    expect(standings(await play(TETA, 5000, { name: 'TETA' }))).toMatchObject([{ period: 'all', stamp: 'all', improved: true, rank: 1, total: 1, above: null }, { period: 'week', stamp: '2026-12-20', rank: 1 }, { period: 'day', stamp: '2026-12-25', rank: 1 }]);
    expect(standings(await play(ANAN, 3000))[0]).toEqual({ period: 'all', stamp: 'all', improved: true, rank: 2, total: 2, above: { name: 'TETA', score: 5000 } });
    const b = await board(ANAN);
    expect(b.rows.map((r) => [r.name, r.score, r.mine])).toEqual([['TETA', 5000, false], ['ANAN', 3000, true]]);
    expect(b.rows[1]).toMatchObject({ rider: 'teta', bestCombo: 3000, tricks: 3, bails: 1 });
    expect(b.me).toBeNull();
  });

  it('never sends or keeps the secret of a player', async () => {
    await play(ANAN, 3000);
    expect(JSON.stringify(await board(TETA))).not.toMatch(/player|aaaa/);
    expect(JSON.stringify((await db.query('select * from scores')).rows)).not.toContain('aaaa');
  });

  it('keeps one row a player: the best', async () => {
    await play(ANAN, 3000);
    expect(standings(await play(ANAN, 2000))[0]).toMatchObject({ improved: false, rank: 1, total: 1 });
    expect(standings(await play(ANAN, 4000))[0]).toMatchObject({ improved: true, rank: 1, total: 1 });
    expect((await board(ANAN)).rows.map((r) => r.score)).toEqual([4000]);
  });

  it('whoever had a score first stays above', async () => {
    await play(TETA, 3000, { name: 'TETA' });
    expect(standings(await play(ANAN, 3000))[0]).toMatchObject({ rank: 2, above: { name: 'TETA', score: 3000 } });
    expect((await board(ANAN)).rows.map((r) => r.name)).toEqual(['TETA', 'ANAN']);
  });

  it('tells you your place below the first ten', async () => {
    for (let i = 0; i < 12; i++) await play(String(i).padStart(30, 'p'), 1000 + i, { name: `P${i}` });
    await play(ANAN, 500);
    const b = await board(ANAN);
    expect(b.rows).toHaveLength(10);
    expect(b.me).toMatchObject({ name: 'ANAN', score: 500, rank: 13, mine: true });
    expect((await board(TETA)).me).toBeNull();
  });

  it('turns the page at midnight in Amman, and counts a run where it began', async () => {
    now = Date.parse('2026-12-25T20:59:30Z');
    expect(standings(await play(ANAN, 3000))[2].stamp).toBe('2026-12-25');
    expect(await board(ANAN, 'day')).toMatchObject({ stamp: '2026-12-26', rows: [] });
    expect((await board(ANAN, 'week')).rows).toHaveLength(1);
  });

  it('refuses a run that came in too soon, or a day later', async () => {
    const t = await ticket(ANAN);
    now += 90_000;
    expect((await call(ANAN, { ...score(3000), ticket: t })).status).toBe(403);
    now += 13 * 3600_000;
    expect((await call(ANAN, { ...score(3000), ticket: t })).status).toBe(403);
    expect((await board(ANAN)).rows).toEqual([]);
  });

  it('takes a ticket once, but the same score again when its answer was lost', async () => {
    const t = await ticket(ANAN);
    now += 125_000;
    expect((await call(ANAN, { ...score(3000), ticket: t })).status).toBe(200);
    const again = await call(ANAN, { ...score(3000), ticket: t });
    expect([again.status, standings(again)[0].improved]).toEqual([200, true]);
    expect((await call(ANAN, { ...score(9000), ticket: t })).status).toBe(409);
  });

  it('refuses tickets that are made up, changed, or somebody else\'s', async () => {
    const t = await ticket(ANAN), [body, sign] = t.split('.');
    const changed = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), at: 0 })).toString('base64url');
    now += 125_000;
    for (const bad of [undefined, '', 'x', 'x.y', `${changed}.${sign}`, `${body}.`]) expect((await call(ANAN, { ...score(3000), ticket: bad })).status).toBe(403);
    expect((await call(TETA, { ...score(3000), ticket: t })).status).toBe(403);
    expect((await call(ANAN, { ...score(3000), ticket: t }, make('other'))).status).toBe(403);
  });

  it('refuses scores nobody could have', async () => {
    for (const over of [{ score: 1_200_001 }, { score: 0 }, { score: -5 }, { score: 1.5 }, { score: '9' }, { bestCombo: 2e9 }, { tricks: 1e6 }]) expect((await play(ANAN, 3000, over)).status).toBe(422);
    expect((await play(ANAN, 3000, { rider: '<b>' })).status).toBe(400);
    expect((await play(ANAN, 1_200_000)).status).toBe(200);
  });

  it('knows the zone of the daily run and keeps it for the day alone', async () => {
    const zone = dailyPlan(now).zone, other = ['skate_park', 'street', 'old_amman'].find((z) => z !== zone)!;
    expect((await call(ANAN, { op: 'start', mode: 'daily', zone: other })).status).toBe(409);
    expect(standings(await play(ANAN, 3000, {}, 'daily', zone)).map((s) => s.period)).toEqual(['day']);
    expect((await board(ANAN, 'day', 'daily', zone)).rows).toHaveLength(1);
    expect((await call(ANAN, { op: 'board', mode: 'daily', zone, period: 'all' })).status).toBe(400);
  });

  it('uses one ticket for a whole sitting of combos', async () => {
    const t = await ticket(ANAN, 'combo');
    for (const n of [500, 900]) { now += 5000; expect((await call(ANAN, { ...score(n), ticket: t })).status).toBe(200); }
    expect((await board(ANAN, 'day', 'combo')).rows.map((r) => r.score)).toEqual([900]);
  });

  it('has one board for shifts, and wants time for each delivery', async () => {
    const t = await ticket(ANAN, 'shift', 'town');
    now += 60_000;
    expect((await call(ANAN, { ...score(3000, { tricks: 40, bestCombo: 0 }), ticket: t })).status).toBe(422);
    expect((await call(ANAN, { ...score(3000, { tricks: 5, bestCombo: 0 }), ticket: t })).status).toBe(200);
    expect((await call(ANAN, { op: 'start', mode: 'shift', zone: 'street' })).status).toBe(400);
  });

  it('changes a tag on every board, and gives a rude one another name', async () => {
    await play(ANAN, 3000);
    await play(ANAN, 900, {}, 'run', 'wadi');
    await call(ANAN, { op: 'rename', name: 'jabal' });
    expect([(await board(ANAN)).rows[0].name, (await board(ANAN, 'all', 'run', 'wadi')).rows[0].name]).toEqual(['JABAL', 'JABAL']);
    expect(((await call(ANAN, { op: 'rename', name: 'f.u.c.k' })).body as { name: string }).name).toMatch(/^[A-Z]+\d\d$/);
  });

  it('refuses nonsense', async () => {
    for (const b of [null, 'x', 5, [], {}]) expect((await service.handle(b)).status).toBe(400);
    expect((await call('short', { op: 'start' })).status).toBe(400);
    expect((await call(ANAN, { op: 'drop' })).status).toBe(400);
    for (const zone of ['constructor', '', null, 'town']) expect((await call(ANAN, { op: 'start', mode: 'run', zone })).status).toBe(400);
    expect((await call(ANAN, { op: 'start', mode: 'run', zone: 'street', rules: RULES + 1 })).status).toBe(409);
  });

  it('clears out old days now and then, never all time', async () => {
    await play(ANAN, 3000);
    now += 61 * 86_400_000;
    await call(ANAN, { op: 'start', mode: 'run', zone: 'street' }, new BoardService(async (t, p) => (await db.query<Record<string, unknown>>(t, p)).rows, 'key', () => now, () => 0));
    expect((await db.query('select stamp from scores')).rows).toEqual([{ stamp: 'all' }]);
    expect((await db.query('select id from spent')).rows).toEqual([]);
  });

  it('tries the tables again after the database was away', async () => {
    let up = false;
    const s = new BoardService(async (t, p) => { if (!up) throw new Error('asleep'); return (await db.query<Record<string, unknown>>(t, p)).rows; }, 'key', () => now, () => 1);
    await expect(call(ANAN, { op: 'start', mode: 'run', zone: 'street' }, s)).rejects.toThrow('asleep');
    up = true;
    expect((await call(ANAN, { op: 'start', mode: 'run', zone: 'street' }, s)).status).toBe(200);
  });
});

it('Limit lets so many through a minute for each address', () => {
  let now = 0;
  const limit = new Limit(2, () => now);
  expect([limit.allow('a'), limit.allow('a'), limit.allow('a'), limit.allow('b')]).toEqual([true, true, false, true]);
  now = 60_000;
  expect(limit.allow('a')).toBe(true);
});
