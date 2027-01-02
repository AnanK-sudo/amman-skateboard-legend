import type { SkaterAnimState } from '@/player/SkaterModel';
import { CHANNELS, WIDTH, wrap, writeRow } from '@/player/ghost/channels';
import { FALLS } from '@/player/bail/falls';
import { TRICKS } from '@/player/tricks/catalog';
import { MOVES } from '@/player/tricks/moves';
import { STALLS } from '@/player/tricks/stalls';
import { SKINS } from '@/player/skins';
import { DECKS } from '@/world/decks';
import { PLACES, gearById, type Worn } from '@/progression/shop/items';

// What two games say to each other. The other side can be anybody with the link, so nothing that comes in is trusted

/** Names as numbers. Both sides have the same list, or they do not ride together */
export const WORDS: readonly string[] = ['', 'none', ...[...new Set([...Object.keys(TRICKS), ...Object.keys(MOVES), ...Object.keys(STALLS), ...Object.keys(FALLS), 'powerslide'])].sort()];
const numbers = new Map(WORDS.map((w, i) => [w, i]));
/** Changes whenever the two could misunderstand each other */
export const VERSION = `1.${WIDTH}.${[...WORDS.join()].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)}`;

const ORIGIN = { x: 0, y: 0, z: 0 };
/** Nobody in the town is further out than this, in metres */
const WORLD = 2000;
const scratch = new Float64Array(WIDTH);

export interface Sample { t: number; row: Int32Array }

/** One moment of the rider. t: milliseconds, by the sender's own clock */
export function pack(t: number, look: SkaterAnimState, flags = 0): Int32Array {
  writeRow(scratch, look, 0, ORIGIN, (w) => numbers.get(w) ?? 0);
  const out = new Int32Array(WIDTH + 1);
  out[0] = t;
  for (let c = 0; c < WIDTH; c++) out[c + 1] = CHANNELS[c].kind === 'angle' ? wrap(scratch[c]) : Math.round(scratch[c]);
  out[14] |= flags; // column 13, FLAG of channels.ts
  return out;
}

export function unpack(data: unknown): Sample | null {
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : null;
  if (!bytes || bytes.length !== (WIDTH + 1) * 4) return null;
  const all = new Int32Array(bytes.slice().buffer), row = all.slice(1);
  for (let c = 0; c < WIDTH; c++) if (Math.abs(row[c]) > WORLD * 100) return null;
  return { t: all[0], row };
}

export interface Hello { version: string; skin: string; stance: 'regular' | 'goofy'; deck: string; worn: Worn }

export function readHello(data: unknown): Hello | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>, worn: Worn = {}, has = d.worn as Record<string, unknown> | undefined;
  for (const place of PLACES) { const gear = typeof has?.[place] === 'string' ? gearById(has[place] as string) : null; if (gear?.place === place) worn[place] = gear.id; }
  return {
    version: String(d.version), stance: d.stance === 'goofy' ? 'goofy' : 'regular', worn,
    skin: SKINS.find((s) => s.id === d.skin)?.id ?? SKINS[SKINS.length - 1].id, deck: DECKS.find((k) => k.id === d.deck)?.id ?? 'default',
  };
}

/** A combo the other one landed: points */
export function readCombo(data: unknown): number | null {
  const n = (data as { combo?: unknown } | null)?.combo;
  return typeof n === 'number' && Number.isInteger(n) && n > 0 && n < 1e9 ? n : null;
}

// --- The invitation ---
export interface Ride { code: string; inviter: boolean }
const KEY = 'anan_skate_ride', KEPT = 60 * 60 * 1000;
/** A phone short of memory throws the page away while the link is being sent. Put on the home screen, it forgets the session too */
const shelf = (): Storage => (matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches ? localStorage : sessionStorage);

/** Remembers who is being ridden with, or with null forgets it */
export function keepRide(ride: Ride | null): void {
  try { if (ride) shelf().setItem(KEY, JSON.stringify({ ...ride, at: Date.now() })); else shelf().removeItem(KEY); } catch { /* private window: nothing to go back to */ }
}

export function keptRide(): Ride | null {
  try {
    const r = JSON.parse(shelf().getItem(KEY) ?? 'null') as { code?: unknown; inviter?: unknown; at?: unknown } | null;
    return typeof r?.code === 'string' && codeIn(`#ride=${r.code}`) && typeof r.at === 'number' && Date.now() - r.at < KEPT ? { code: r.code, inviter: r.inviter === true } : null;
  } catch { return null; }
}

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789', LENGTH = 16;

export function newCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(LENGTH)), (b) => LETTERS[b % LETTERS.length]).join('');
}

/** After the #, which browsers never send to the site */
export const linkFor = (code: string, page: string): string => `${page.split('#')[0].split('?')[0]}#ride=${code}`;
export const codeIn = (hash: string): string | null => new RegExp(`^#ride=([${LETTERS}]{${LENGTH}})$`).exec(hash)?.[1] ?? null;
