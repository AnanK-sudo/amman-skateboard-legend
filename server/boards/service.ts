/// <reference types="node" />
import { createHash, randomUUID } from 'node:crypto';
import { stampOf } from '../../src/progression/boards/ammanDate.js';
import { dailyZone } from '../../src/progression/boards/dailyDeal.js';
import { MEDAL_TARGETS } from '../../src/progression/boards/medals.js';
import type { BoardReply, SharedRow, Standing, SubmitReply } from '../../src/progression/boards/protocol.js';
import { cleanTag } from '../../src/progression/boards/tag.js';
import { BOARD_SIZE, RULES, SHIFT_ZONE, type Mode, type Period } from '../../src/progression/boards/types.js';
import { seal, unseal, type Ticket } from './ticket.js';

export type Query = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
export interface Reply { status: number; body: unknown }

/** Relative imports with .js and nothing from the browser in here: this runs on Vercel as plain modules */

const SCHEMA = [
  `create table if not exists scores (
    board text not null, stamp text not null, player text not null,
    name text not null, rider text not null, score int not null, best_combo int not null, tricks int not null, bails int not null,
    at double precision not null,
    primary key (board, stamp, player))`,
  'create index if not exists scores_ladder on scores (board, stamp, score desc, at)',
  'create index if not exists scores_player on scores (player)',
  'create table if not exists spent (id text primary key, score int not null, at double precision not null)',
];

const MODES: readonly Mode[] = ['run', 'combo', 'daily', 'shift'];
const PERIODS: readonly Period[] = ['all', 'week', 'day'];
/** Real seconds before a score can come in. Pausing only makes it longer. The daily run is 90 on some days */
const LEAST: Record<Mode, number> = { run: 120, daily: 90, shift: 5, combo: 0 };
/** The ticket may arrive late when the server had to wake up */
const SLACK = 15;
const TICKET_LIFE = 12 * 3600_000;
/** Far past anything a person has done, and no further */
const OVER_LEGEND = 10;
/** 110 dinars is Legend, in piastres */
const SHIFT_CAP = 11_000 * OVER_LEGEND;
const SECONDS_PER_DELIVERY = 4;
/** How long the boards of past days and weeks are kept */
const KEEP = 60 * 86_400_000;

const refuse = (status: number, error: string): Reply => ({ status, body: { error } });
const isCount = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= most;
const boardName = (zone: string, mode: Mode): string => `${zone}/${mode}/${RULES}`;
const isBoard = (mode: unknown, zone: unknown): boolean => MODES.includes(mode as Mode) && (mode === 'shift' ? zone === SHIFT_ZONE : Object.keys(MEDAL_TARGETS).includes(zone as string));
const capOf = (mode: Mode, zone: string): number => (mode === 'shift' ? SHIFT_CAP : MEDAL_TARGETS[zone][3] * OVER_LEGEND);

export class BoardService {
  private ready: Promise<unknown> | null = null;

  /** key: signs the tickets. Changing it only voids the ones that are out */
  constructor(private readonly query: Query, private readonly key: string, private readonly now: () => number = Date.now, private readonly random: () => number = Math.random) {}

  async handle(body: unknown): Promise<Reply> {
    const b = body as Record<string, unknown> | null;
    if (!b || typeof b !== 'object' || typeof b.player !== 'string' || !/^[\w-]{20,64}$/.test(b.player)) return refuse(400, 'player');
    if (b.rules !== RULES) return refuse(409, 'rules');
    // The secret itself is never kept: whoever reads the table cannot play as somebody else
    const player = createHash('sha256').update(b.player).digest('hex');
    if (b.op === 'start') return this.start(player, b);
    if (b.op !== 'submit' && b.op !== 'board' && b.op !== 'rename') return refuse(400, 'op');
    await this.prepare();
    return b.op === 'submit' ? this.submit(player, b) : b.op === 'board' ? this.board(player, b) : this.rename(player, b);
  }

  /** Tables are made on first use, so a new database needs no setting up */
  private prepare(): Promise<unknown> {
    this.ready ??= (async () => { for (const s of SCHEMA) await this.query(s); })().catch((e) => { this.ready = null; throw e; });
    return this.ready;
  }

  private async start(player: string, b: Record<string, unknown>): Promise<Reply> {
    if (!isBoard(b.mode, b.zone)) return refuse(400, 'board');
    const at = this.now(), ticket: Ticket = { id: randomUUID(), player, mode: b.mode as Mode, zone: b.zone as string, at };
    if (ticket.mode === 'daily' && dailyZone(at) !== ticket.zone) return refuse(409, 'day');
    // Wakes the database too, so that it is up when the run ends
    await this.prepare();
    if (this.random() < 0.02) await Promise.all([
      this.query('delete from spent where at < $1', [at - TICKET_LIFE * 2]),
      this.query("delete from scores where stamp <> 'all' and at < $1", [at - KEEP]),
    ]);
    return { status: 200, body: { ticket: seal(ticket, this.key) } };
  }

  private async submit(player: string, b: Record<string, unknown>): Promise<Reply> {
    const t = unseal(b.ticket, this.key), now = this.now();
    if (!t || t.player !== player) return refuse(403, 'ticket');
    const age = now - t.at;
    if (age > TICKET_LIFE || age < (LEAST[t.mode] - SLACK) * 1000) return refuse(403, 'time');
    const cap = capOf(t.mode, t.zone), { score, bestCombo, tricks, bails, rider } = b;
    if (!isCount(score, cap) || score === 0 || !isCount(bestCombo, cap) || !isCount(tricks, 9999) || !isCount(bails, 9999)) return refuse(422, 'score');
    if (t.mode === 'shift' && tricks > age / 1000 / SECONDS_PER_DELIVERY + 1) return refuse(422, 'score');
    if (typeof rider !== 'string' || !/^\w{0,24}$/.test(rider)) return refuse(400, 'rider');
    // One ticket, one score, but the same one may come again when the answer got lost
    if (t.mode !== 'combo' && !(await this.query('insert into spent (id, score, at) values ($1, $2, $3) on conflict do nothing returning id', [t.id, score, now])).length) {
      const [was] = await this.query('select score from spent where id = $1', [t.id]);
      if (was?.score !== score) return refuse(409, 'spent');
    }
    const name = cleanTag(b.name), board = boardName(t.zone, t.mode);
    // A sitting goes on, so its combos count where they were landed; a run counts where it began
    const at = t.mode === 'combo' ? now : t.at;
    const standings = await Promise.all((t.mode === 'daily' ? ['day' as const] : PERIODS).map(async (period): Promise<Standing> => {
      const stamp = stampOf(period, at);
      const up = await this.query(
        `insert into scores (board, stamp, player, name, rider, score, best_combo, tricks, bails, at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         on conflict (board, stamp, player) do update set name = excluded.name, rider = excluded.rider, score = excluded.score, best_combo = excluded.best_combo, tricks = excluded.tricks, bails = excluded.bails, at = excluded.at
         where scores.score < excluded.score or (scores.score = excluded.score and scores.at = excluded.at) returning score`,
        [`${board}/${period}`, stamp, player, name, rider, score, bestCombo, tricks, bails, at]);
      return { period, stamp, improved: up.length > 0, ...(await this.place(`${board}/${period}`, stamp, player)) };
    }));
    return { status: 200, body: { name, standings } satisfies SubmitReply };
  }

  /** Equal scores: whoever was there first stays above */
  private async place(board: string, stamp: string, player: string): Promise<Pick<Standing, 'rank' | 'total' | 'above'>> {
    const [r] = await this.query(
      `with me as (select score, at from scores where board = $1 and stamp = $2 and player = $3),
         over as (select s.name, s.score, s.at from scores s, me where s.board = $1 and s.stamp = $2 and (s.score > me.score or (s.score = me.score and s.at < me.at)))
       select (select count(*) from over)::int + 1 as rank, (select count(*) from scores where board = $1 and stamp = $2)::int as total, a.name, a.score
       from (select 1) one left join (select name, score from over order by score asc, at desc limit 1) a on true`, [board, stamp, player]);
    return { rank: r.rank as number, total: r.total as number, above: r.name == null ? null : { name: r.name as string, score: r.score as number } };
  }

  private async board(player: string, b: Record<string, unknown>): Promise<Reply> {
    const mode = b.mode as Mode, period = b.period as Period;
    if (!isBoard(mode, b.zone) || !PERIODS.includes(period) || (mode === 'daily' && period !== 'day')) return refuse(400, 'board');
    const board = `${boardName(b.zone as string, mode)}/${period}`, stamp = stampOf(period, this.now());
    const row = ({ player: p, best_combo, ...r }: Record<string, unknown>): SharedRow => ({ ...r, bestCombo: best_combo, mine: p === player }) as unknown as SharedRow;
    const pick = 'select player, name, rider, score, best_combo, tricks, bails, at as date from scores where board = $1 and stamp = $2';
    const [top, own] = await Promise.all([
      this.query(`${pick} order by score desc, at limit ${BOARD_SIZE}`, [board, stamp]),
      this.query(`${pick} and player = $3`, [board, stamp, player]),
    ]);
    const rows = top.map(row), further = own.length && !rows.some((r) => r.mine);
    const me = further ? { ...row(own[0]), rank: (await this.place(board, stamp, player)).rank } : null;
    return { status: 200, body: { stamp, rows, me } satisfies BoardReply };
  }

  /** One player, one tag: it changes on every board */
  private async rename(player: string, b: Record<string, unknown>): Promise<Reply> {
    const name = cleanTag(b.name);
    await this.query('update scores set name = $2 where player = $1 and name <> $2', [player, name]);
    return { status: 200, body: { name } };
  }
}
