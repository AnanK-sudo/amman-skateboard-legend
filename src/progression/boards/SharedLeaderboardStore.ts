import type { LocalLeaderboardStore } from './LocalLeaderboardStore';
import type { BoardReply, Standing, SubmitReply } from './protocol';
import { RULES, type BoardKey, type Entry, type LeaderboardStore, type Mode, type Placed, type Row } from './types';

const PLAYER_KEY = 'anan_skate_player';
/** Milliseconds. A board you look at gives up sooner than a score you earned */
const READ_WAIT = 4000, SEND_WAIT = 7000, RETRY = 1200;
/** One ticket for a sitting of combos; the server's lasts twice as long */
const SITTING = 6 * 3600_000;

type Ask = <T>(body: Record<string, unknown>, wait: number) => Promise<T>;
/** The server said no. Asking again would not change that */
class Refused extends Error {}

/** A random secret that stands for this browser. The server keeps only a hash of it */
function playerSecret(): string {
  try {
    const kept = localStorage.getItem(PLAYER_KEY);
    if (kept && /^[\w-]{20,64}$/.test(kept)) return kept;
  } catch { /* a new one each time then */ }
  const made = [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem(PLAYER_KEY, made); } catch { /* it lasts until the page closes */ }
  return made;
}

const isReply = (v: unknown): v is BoardReply => Array.isArray((v as BoardReply | null)?.rows);

/**
 * The boards everyone shares. The local ones are kept as well: they hold the player's own bests, and they answer whenever
 * the server does not. House scores are mixed in here, so the server only ever has people in it.
 */
export class SharedLeaderboardStore implements LeaderboardStore {
  shared = true;
  private readonly player = playerSecret();
  /** No server behind this page at all, as on the dev server */
  private gone = false;
  private readonly tickets = new Map<string, { at: number; ticket: Promise<string> }>();
  /** The last score sent: three boards ask about the same one */
  private sent: { id: string; score: number; name: string; reply: Promise<SubmitReply> } | null = null;
  /** The row just above the last score, for each board it is on */
  private readonly over = new Map<string, Row[]>();

  constructor(private readonly local: LocalLeaderboardStore, private readonly house: (board: BoardKey, stamp: string) => Entry[], private readonly url: string, private readonly now: () => number = Date.now) {}

  start(zone: string, mode: Mode): void {
    const ticket = this.ask<{ ticket: string }>({ op: 'start', zone, mode }, SEND_WAIT).then((r) => r.ticket);
    // Heard about when the score is sent
    ticket.catch(() => {});
    this.tickets.set(`${zone}/${mode}`, { at: this.now(), ticket });
  }

  async submit(board: BoardKey, entry: Entry): Promise<Placed> {
    const here = await this.local.submit(board, entry);
    // Bests from before there were boards: nobody saw them happen
    if (!entry.date || this.gone) return here;
    try {
      const { standings } = await this.send(board, entry), s = standings.find((x) => x.period === board.period);
      if (!s) return here;
      this.shared = true;
      const placed = this.placed(board, entry, s);
      return { ...placed, best: here.best };
    } catch {
      this.shared = false;
      return here;
    }
  }

  async top(board: BoardKey, n: number): Promise<Row[]> {
    if (!this.gone) {
      try {
        const r = await this.ask<BoardReply>({ op: 'board', zone: board.zone, mode: board.mode, period: board.period }, READ_WAIT);
        if (!isReply(r)) throw new Error('reply');
        this.shared = true;
        return this.merged(board, r, n);
      } catch { /* the local one then */ }
    }
    this.shared = false;
    return this.local.top(board, n);
  }

  async around(board: BoardKey, id: string, n: number): Promise<Row[]> {
    return this.over.get(`${id} ${board.period}`) ?? this.local.around(board, id, n);
  }

  /** From this browser: it knows, and it answers at once */
  mine(board: BoardKey): Promise<number> { return this.local.mine(board); }

  /** The player's row comes last when it is not among the first n */
  private merged(board: BoardKey, r: BoardReply, n: number): Row[] {
    const house = this.house(board, r.stamp);
    const all = [...house.map((e) => ({ ...e, mine: false, house: true })), ...r.rows.map((e, i) => ({ ...e, id: `shared-${i}`, house: false }))]
      .sort((a, b) => b.score - a.score).map((e, i): Row => ({ ...e, rank: i + 1 }));
    const rows = all.slice(0, n), own = all.find((e) => e.mine);
    if (own && own.rank > n) rows.push(own);
    if (r.me) rows.push({ ...r.me, id: 'shared-me', house: false, rank: r.me.rank + house.filter((h) => h.score >= r.me!.score).length });
    return rows;
  }

  private placed(board: BoardKey, entry: Entry, s: Standing): Omit<Placed, 'best'> {
    const key = `${entry.id} ${board.period}`;
    if (!s.improved) { this.over.delete(key); return { rank: 0, total: s.total, kept: false }; }
    const house = this.house(board, s.stamp), over = house.filter((h) => h.score >= entry.score), rank = s.rank + over.length;
    const next = [...over, ...(s.above ? [s.above] : [])].sort((a, b) => a.score - b.score)[0];
    if (this.over.size > 30) this.over.clear();
    const row = (r: number, e: { name: string; score: number }, mine: boolean): Row => ({ ...entry, id: mine ? entry.id : 'above', name: e.name, score: e.score, rank: r, mine, house: false });
    this.over.set(key, [...(next ? [row(rank - 1, next, false)] : []), row(rank, entry, true)]);
    return { rank, total: s.total + house.length, kept: true };
  }

  private send(board: BoardKey, entry: Entry): Promise<SubmitReply> {
    const { sent } = this, same = sent?.id === entry.id && sent.score === entry.score;
    if (sent && same && sent.name === entry.name) return sent.reply;
    const reply = sent && same
      ? sent.reply.then(async (r) => { await this.ask({ op: 'rename', name: entry.name }, SEND_WAIT); return r; })
      : this.hand(board, entry);
    this.sent = { id: entry.id, score: entry.score, name: entry.name, reply };
    return reply;
  }

  private async hand(board: BoardKey, entry: Entry): Promise<SubmitReply> {
    const key = `${board.zone}/${board.mode}`, sitting = board.mode === 'combo';
    if (sitting && this.now() - (this.tickets.get(key)?.at ?? -Infinity) > SITTING) this.start(board.zone, board.mode);
    const kept = this.tickets.get(key);
    if (!kept) throw new Refused('no ticket');
    if (!sitting) this.tickets.delete(key);
    try {
      const ticket = await kept.ticket, { name, rider, score, bestCombo, tricks, bails } = entry;
      const body = { op: 'submit', ticket, name, rider, score, bestCombo, tricks, bails };
      return await this.ask<SubmitReply>(body, SEND_WAIT).catch(async (e) => {
        if (e instanceof Refused) throw e;
        await new Promise((r) => setTimeout(r, RETRY));
        return this.ask<SubmitReply>(body, SEND_WAIT);
      });
    } catch (e) {
      // The next combo tries with a new one
      if (sitting) this.tickets.delete(key);
      throw e;
    }
  }

  private ask: Ask = async (body, wait) => {
    if (this.gone) throw new Refused('gone');
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), wait);
    try {
      const res = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, player: this.player, rules: RULES }), signal: stop.signal, keepalive: true });
      if (!res.headers.get('content-type')?.includes('json')) {
        // A page, or nothing, where the server should be. A gateway that is down answers like that too, with a 5xx
        if (res.status < 500) this.gone = true;
        throw new Refused('no server');
      }
      if (res.status === 503) this.gone = true;
      if (res.status >= 400 && res.status < 500 || this.gone) throw new Refused(String(res.status));
      if (!res.ok) throw new Error(String(res.status));
      return await res.json();
    } finally { clearTimeout(timer); }
  };
}
