/** What is kept of the run goals and the spots */
export interface GoalsSave {
  /** Zones where all five letters were collected in one run */
  letters: string[];
  /** Zones whose lost tape was found */
  tapes: string[];
  /** Most score tiers reached in one run, by zone */
  tiers: Record<string, number>;
  /** The player's best at each spot, by spot id */
  spots: Record<string, number>;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string'))] : []);

const numbers = (v: unknown): Record<string, number> =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, n]) => typeof n === 'number' && Number.isFinite(n) && n > 0)) : {};

/** Whatever was stored, or nothing at all, as goals that can be used. Always a fresh object */
export function readGoals(raw: unknown): GoalsSave {
  const g = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { letters: strings(g.letters), tapes: strings(g.tapes), tiers: numbers(g.tiers), spots: numbers(g.spots) };
}
