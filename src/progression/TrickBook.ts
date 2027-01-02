import { TRICK_LIST, type Dir, type Family, type TrickDef } from '@/player/tricks/catalog';

/** Dinars for a trick landed for the very first time */
export const NEW_TRICK_PAYS = 1;

/** Spins and plain airs come by themselves, and a double is more of the same flip */
const LEFT_OUT = new Set<Family>(['spin', 'air']);
/** Everything there is to collect, easiest to find first */
export const BOOK: readonly TrickDef[] = TRICK_LIST.filter((t) => !t.base && !LEFT_OUT.has(t.family));
const IN_BOOK = new Set(BOOK.map((t) => t.id));

const KEY: Partial<Record<Family, string>> = { flip: 'J', grab: 'L', grind: 'F', step: 'L' };
const keysOf = (dir: Dir, key: string): string => [...(dir === 'none' ? '' : dir), key].join(' + ');

/** Every trick ever landed, kept in the save. Each pays once */
export class TrickBook {
  private readonly has: Set<string>;

  constructor(private readonly kept: string[]) { this.has = new Set(kept); }

  get landed(): ReadonlySet<string> { return this.has; }
  get count(): number { return BOOK.filter((t) => this.has.has(t.id)).length; }

  /** True when this is the first time */
  add(id: string): boolean {
    if (!IN_BOOK.has(id) || this.has.has(id)) return false;
    this.has.add(id);
    this.kept.push(id);
    return true;
  }

  /** The next one to try: flips, grabs and grinds by turns, so it is never three of a kind. Null once all are done */
  next(): { id: string; name: string; keys: string } | null {
    const open = (f: Family) => BOOK.filter((t) => t.family === f && t.dir && !this.has.has(t.id));
    const families: Family[] = ['flip', 'grind', 'grab', 'step'];
    const fullest = families.map(open).sort((a, b) => b.length - a.length)[0], t = fullest[0];
    return t ? { id: t.id, name: t.name, keys: keysOf(t.dir!, KEY[t.family]!) } : null;
  }
}
