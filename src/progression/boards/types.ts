/** Raise it when scoring changes: every board starts afresh and the old scores are left behind */
export const RULES = 1;
/** Rows on a board */
export const BOARD_SIZE = 10;

/** run: a two-minute run. combo: one banked combo, any time. daily: the run that is the same for everyone that day. shift: a coffee shift, scored in piastres */
export type Mode = 'run' | 'combo' | 'daily' | 'shift';
/** Shifts go all over town, so they have one board */
export const SHIFT_ZONE = 'town';
export type Period = 'day' | 'week' | 'all';

export interface BoardKey { zone: string; mode: Mode; period: Period; rules: number }

export interface Entry {
  /** Random, made by whoever submits it */
  id: string;
  /** The player's tag, already normalised */
  name: string;
  /** Skin id, or empty when it is not known */
  rider: string;
  score: number;
  bestCombo: number;
  tricks: number;
  bails: number;
  /** Milliseconds, 0 when it is not known. It decides which day and week the entry belongs to */
  date: number;
}

export interface Row extends Entry {
  rank: number;
  mine: boolean;
  /** Put there by the game, so an empty board has someone to beat */
  house: boolean;
}

export interface Placed {
  /** Beyond BOARD_SIZE it did not make the board, unless kept says so. 0: a better one of the player's stays there instead */
  rank: number;
  /** Set by a store that keeps everyone, however far down */
  kept?: boolean;
  total: number;
  /** The player's best on this board before this entry, 0 for none */
  best: number;
}

/** Where scores are kept. Async so that a store on a server can take the place of the local one */
export interface LeaderboardStore {
  /** Whether the last answer came from the boards everyone shares */
  readonly shared: boolean;
  /** A run or a shift begins there; its score is handed in when it is over */
  start(zone: string, mode: Mode): void;
  /** The player's best score there, 0 for none */
  mine(board: BoardKey): Promise<number>;
  /** An id already on the board is replaced when the score is at least as good, which is also how an entry is renamed */
  submit(board: BoardKey, entry: Entry): Promise<Placed>;
  /** May end with one row more: the player's own, when it is further down */
  top(board: BoardKey, n: number): Promise<Row[]>;
  /** Up to n rows with that entry in the middle, or as near to it as the ends allow; none when it is not on the board */
  around(board: BoardKey, id: string, n: number): Promise<Row[]>;
}
