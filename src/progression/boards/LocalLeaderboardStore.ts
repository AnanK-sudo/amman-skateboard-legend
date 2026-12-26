import { stampOf } from './ammanDate';
import { normaliseTag } from './tag';
import { BOARD_SIZE, type BoardKey, type Entry, type LeaderboardStore, type Placed, type Row } from './types';

const KEY = 'anan_skate_boards';

/** One day's, one week's or all-time scores, best first */
interface Page { stamp: string; entries: Entry[] }

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** null for anything that is not a whole, sensible entry */
function readEntry(v: unknown): Entry | null {
  const e = v as Entry | null;
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !e.id || typeof e.name !== 'string' || typeof e.rider !== 'string') return null;
  const name = normaliseTag(e.name);
  if (!name || ![e.score, e.bestCombo, e.tricks, e.bails, e.date].every(isCount) || e.score === 0 || e.date > 8.64e15) return null;
  return { id: e.id, name, rider: e.rider, score: e.score, bestCombo: e.bestCombo, tricks: e.tricks, bails: e.bails, date: e.date };
}

function readPages(raw: string | null): Map<string, Page> {
  const pages = new Map<string, Page>();
  try {
    for (const [key, v] of Object.entries(JSON.parse(raw ?? '{}') as Record<string, Page | null>)) {
      if (typeof v?.stamp !== 'string' || !Array.isArray(v.entries)) continue;
      const entries = v.entries.map(readEntry).filter((e): e is Entry => e !== null);
      pages.set(key, { stamp: v.stamp, entries: sorted(entries).slice(0, BOARD_SIZE) });
    }
  } catch { /* a broken save starts over */ }
  return pages;
}

/** Equal scores: whoever was there first stays above */
const sorted = (entries: Entry[]): Entry[] => [...entries].sort((a, b) => b.score - a.score);
const nameOf = (b: BoardKey): string => [b.zone, b.mode, b.period, b.rules].join('/');

/**
 * The top ten of every board, in this browser. A day or week board starts over when the date in Amman moves on.
 * House scores are worked out, never saved, so they can be tuned.
 */
export class LocalLeaderboardStore implements LeaderboardStore {
  readonly shared = false;
  private pages = new Map<string, Page>();
  /** The text the pages were read from, to notice another tab writing */
  private raw: string | null = null;

  constructor(private readonly house: (board: BoardKey, stamp: string) => Entry[] = () => [], private readonly now: () => Date = () => new Date()) {}

  start(): void { /* nobody to tell */ }

  async mine(board: BoardKey): Promise<number> {
    return this.rows(board).find((r) => r.mine)?.score ?? 0;
  }

  async submit(board: BoardKey, entry: Entry): Promise<Placed> {
    this.read();
    const key = nameOf(board), stamp = stampOf(board.period, entry.date || this.now()), kept = this.pages.get(key);
    // A run from before the page turned: its board is gone
    const late = kept !== undefined && kept.stamp > stamp;
    const others = kept?.stamp === stamp ? kept.entries : [];
    const was = others.find((e) => e.id === entry.id);
    const best = Math.max(0, ...others.filter((e) => e.id !== entry.id).map((e) => e.score));
    const next = was && was.score > entry.score ? was : entry;
    // A renamed entry keeps its place among equals
    const entries = sorted(was ? others.map((e) => (e === was ? next : e)) : [...others, next]);
    const rows = this.withHouse(board, stamp, entries);
    if (!late && entries.indexOf(next) < BOARD_SIZE) {
      this.pages.set(key, { stamp, entries: entries.slice(0, BOARD_SIZE) });
      this.write();
    }
    return { rank: rows.findIndex((r) => r.id === entry.id) + 1, total: rows.length, best };
  }

  async top(board: BoardKey, n: number): Promise<Row[]> {
    return this.rows(board).slice(0, n);
  }

  async around(board: BoardKey, id: string, n: number): Promise<Row[]> {
    const rows = this.rows(board), at = rows.findIndex((r) => r.id === id);
    if (at < 0) return [];
    const from = Math.max(0, Math.min(at - Math.floor(n / 2), rows.length - n));
    return rows.slice(from, from + n);
  }

  /** The board as it stands now */
  private rows(board: BoardKey): Row[] {
    this.read();
    const stamp = stampOf(board.period, this.now()), page = this.pages.get(nameOf(board));
    return this.withHouse(board, stamp, page?.stamp === stamp ? page.entries : []).slice(0, BOARD_SIZE);
  }

  private withHouse(board: BoardKey, stamp: string, mine: Entry[]): Row[] {
    const house = new Set(this.house(board, stamp));
    return sorted([...house, ...mine]).map((e, i) => ({ ...e, rank: i + 1, mine: !house.has(e), house: house.has(e) }));
  }

  private read(): void {
    let raw: string | null;
    try { raw = localStorage.getItem(KEY); } catch { return; }
    if (raw === this.raw) return;
    this.raw = raw;
    this.pages = readPages(raw);
  }

  private write(): void {
    const raw = JSON.stringify(Object.fromEntries(this.pages));
    // Without room to save, the boards last until the page closes
    try { localStorage.setItem(KEY, raw); this.raw = raw; } catch { /* see above */ }
  }
}
