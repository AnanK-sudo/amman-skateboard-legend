import { decode, encode, fromBase64, toBase64, type Recording } from './ghostFormat';

const KEY = 'anan_skate_ghost_';
/** Characters one ghost may take. A full run is around a third of it; anything over is not ours */
const MAX_SIZE = 120_000;

/** The best run of each zone, kept in the browser. Never throws: with no room to save, the ghost lasts until the page closes */
export class GhostStore {
  private readonly session = new Map<string, string>();

  load(zone: string): Recording | null {
    let text = this.session.get(zone);
    if (text === undefined) try { text = localStorage.getItem(KEY + zone) ?? undefined; } catch { /* private windows may refuse */ }
    if (typeof text !== 'string' || text.length > MAX_SIZE) return null;
    const bytes = fromBase64(text);
    return bytes && decode(bytes);
  }

  /** Keeps it when it beats the one there. True when it did */
  offer(zone: string, run: Recording): boolean {
    if (run.score <= (this.load(zone)?.score ?? 0)) return false;
    const text = toBase64(encode(run));
    if (text.length > MAX_SIZE) return false;
    this.session.set(zone, text);
    try { localStorage.setItem(KEY + zone, text); } catch { /* full, or refused */ }
    return true;
  }
}
