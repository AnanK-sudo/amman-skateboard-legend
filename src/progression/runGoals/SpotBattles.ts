import { SPOTS, spotAt, type SpotDef } from '@/world/spots';
import type { LandedTrick } from '@/player/TrickSystem';

export interface SpotResult {
  spot: SpotDef;
  score: number;
  /** taken: off the house rider. raised: the player's own score went up */
  kind: 'taken' | 'raised';
}

/**
 * Who holds each spot. The rule: a trick counts for the spot it was landed or begun in, and the tricks of one spot
 * score as a combo of their own. So a combo may start before a spot, leave it and come back; what was
 * done elsewhere is simply not counted. It still has to be banked: a bail loses it here too.
 */
export class SpotBattles {
  /** The open combo, split by spot. The tricks are the combo's own objects, so a grind that goes on keeps earning */
  private readonly open = new Map<SpotDef, LandedTrick[]>();

  constructor(private readonly best: Record<string, number>, private readonly spots: SpotDef[] = SPOTS) {}

  at(zone: string, x: number, z: number): SpotDef | null { return spotAt(zone, x, z, this.spots); }

  bestAt(spot: SpotDef): number { return this.best[spot.id] ?? 0; }
  owned(spot: SpotDef): boolean { return this.bestAt(spot) > spot.score; }

  land(spot: SpotDef | null, trick: LandedTrick): void {
    if (!spot) return;
    const tricks = this.open.get(spot);
    if (tricks) tricks.push(trick);
    else this.open.set(spot, [trick]);
  }

  /** What the open combo is worth at this spot so far */
  running(spot: SpotDef): number {
    const tricks = this.open.get(spot) ?? [];
    return Math.round(tricks.reduce((s, t) => s + t.points, 0)) * new Set(tricks.map((t) => t.ids[0])).size;
  }

  /** The combo was banked: every spot it beat */
  bank(): SpotResult[] {
    const out: SpotResult[] = [];
    for (const spot of this.open.keys()) {
      const score = this.running(spot), had = this.owned(spot);
      if (score <= this.bestAt(spot)) continue;
      this.best[spot.id] = score;
      if (this.owned(spot)) out.push({ spot, score, kind: had ? 'raised' : 'taken' });
    }
    this.open.clear();
    return out;
  }

  /** The combo was lost */
  drop(): void { this.open.clear(); }
}
