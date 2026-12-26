import type { Entry, Period } from './types';

/** What the browser and api/boards.ts say to each other */
export interface SharedRow extends Omit<Entry, 'id'> { mine: boolean }

/** me: the player's own row when it is below the ones listed */
export interface BoardReply { stamp: string; rows: SharedRow[]; me: (SharedRow & { rank: number }) | null }

export interface Standing {
  period: Period;
  stamp: string;
  /** False when a better one of the player's is there already; rank and above are about that one then */
  improved: boolean;
  rank: number;
  total: number;
  above: { name: string; score: number } | null;
}

/** name: the tag as the board has it */
export interface SubmitReply { name: string; standings: Standing[] }
