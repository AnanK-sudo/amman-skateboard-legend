export const RANKS = ['D', 'C', 'B', 'A', 'S', 'S+'] as const;
export type RankName = (typeof RANKS)[number];

/** What a banked combo is multiplied by at each rank */
export const RANK_BONUS = [1, 1.05, 1.1, 1.2, 1.3, 1.5];
/** Points that fill the gauge from one rank to the next; at the top, from empty to full */
const COST = [500, 1200, 2000, 3000, 6500, 5000];
/** Points a second that leak out while nothing is linked: the higher, the faster */
const DRAIN = [20, 45, 85, 150, 260, 750];
/** Share of the drain while a combo is open */
const OPEN = 0.35;
/** One trick never brings more than this, so a signature move does not skip the ranks */
const MOST_PER_TRICK = 900;
/** The last tricks looked at for variety, and how many of them have to differ for full worth */
const LOOK_BACK = 8;
const VARIED = 5;
/** Where the gauge stands after going up and after slipping down, so a rank does not flicker */
const START_UP = 0.25;
const START_DOWN = 0.65;
const BAIL_RANKS = 2;

/** How the player has been skating lately, D to S+: fed by varied tricks, drained by time, knocked down by a bail */
export class StyleRank {
  private _rank = 0;
  private _fill = 0;
  private recent: string[] = [];

  /** 0 for D to 5 for S+ */
  get rank(): number { return this._rank; }
  get name(): RankName { return RANKS[this._rank]; }
  /** 0 to 1 of the way to the next rank */
  get fill(): number { return this._fill; }
  get bonus(): number { return RANK_BONUS[this._rank]; }
  /** 0 to 1, for the music */
  get intensity(): number { return this._rank / (RANKS.length - 1); }

  land(id: string, points: number): void {
    this.recent = [...this.recent, id].slice(-LOOK_BACK);
    const variety = Math.min(1, new Set(this.recent).size / VARIED);
    this._fill += Math.min(MOST_PER_TRICK, points) * variety / COST[this._rank];
    if (this._fill < 1) return;
    if (this._rank === RANKS.length - 1) { this._fill = 1; return; }
    this._rank++;
    this._fill = START_UP;
  }

  update(delta: number, comboOpen: boolean): void {
    this._fill -= DRAIN[this._rank] * (comboOpen ? OPEN : 1) * delta / COST[this._rank];
    if (this._fill > 0) return;
    this._fill = this._rank > 0 ? START_DOWN : 0;
    this._rank = Math.max(0, this._rank - 1);
  }

  bail(): void {
    this._rank = Math.max(0, this._rank - BAIL_RANKS);
    this._fill = this._rank > 0 ? START_UP : 0;
  }

  reset(): void {
    this._rank = this._fill = 0;
    this.recent = [];
  }
}
