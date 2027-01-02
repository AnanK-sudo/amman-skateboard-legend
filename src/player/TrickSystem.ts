import { TRICKS, GRAB_TICK_POINTS, SPIN_MULTIPLIER, spinTrick } from './tricks/catalog';
import type { LandingQuality } from './LandingJudge';
import { Staleness } from './Staleness';

/** What a landing does to the points of its air */
const QUALITY_WORTH: Record<LandingQuality, number> = { perfect: 1.25, clean: 1, sketchy: 0.7 };
/** Riding in backward is harder */
const FAKIE_WORTH = 1.2;
/** At this share of its points or less, a trick is called stale on screen */
const STALE_AT = 0.6;
/** A flip thrown after another trick in the same air */
const LATE_WORTH = 1.25;

export interface LandedTrick {
  /** Catalog ids it counts as, for challenges and stats (a 360 kickflip is kickflip and spin_360) */
  ids: string[];
  name: string;
  points: number;
  /** Repeated so much that it lost a good part of its worth */
  stale: boolean;
}

export interface AirSummary {
  airTricks: string[];
  halfTurns: number;
  grabTicks: number;
  ollied: boolean;
  offPipe?: boolean;
  /** The half turn was only the way round to come back down nose first: it names the air and is not a spin */
  airTurn?: 'Frontside' | 'Backside' | null;
}

/** More of a tow already in the combo: they pay, but are no new trick to multiply by */
const SAME_TOW = new Set(['skitch_on', 'skitch_lift', 'skitch_corner']);
const different = (ids: string[]): number => Math.max(Math.min(1, ids.length), new Set(ids.filter(id => !SAME_TOW.has(id))).size);

const LINKS = new Set(['manual', 'revert']);
const isLink = (id: string): boolean => LINKS.has(TRICKS[id]?.family);

export class TrickSystem {
  private chain: LandedTrick[] = [];
  private landed: LandedTrick[] = [];
  private readonly staleness = new Staleness();
  /** Times every point of a trick: the twist of a daily run */
  worth: (id: string) => number = () => 1;

  get comboActive(): boolean { return this.chain.length > 0; }
  /** Different tricks, so repeating one trick never raises it */
  get comboMultiplier(): number { return different(this.comboIds); }
  /** What the multiplier would be with this trick landed too */
  multiplierWith(id: string): number { return different([...this.comboIds, id]); }
  get revertsInCombo(): number { return this.chain.filter(t => t.ids[0] === 'revert').length; }
  get manualsInCombo(): number { return this.chain.filter(t => TRICKS[t.ids[0]]?.family === 'manual').length; }
  get comboScore(): number { return Math.round(this.chain.reduce((s, t) => s + t.points, 0)) * this.comboMultiplier; }
  /** What was landed, one id a trick, for the special meter */
  get comboIds(): string[] { return this.chain.map(t => t.ids[0]); }
  get comboChain(): string[] { return this.chain.map(t => t.name); }

  getBaseScore(id: string): number { return TRICKS[id]?.score ?? 0; }

  /**
   * Adds a trick to the combo; a trick repeated in the same combo scores half each time and does not raise the multiplier.
   * One leaned on in earlier combos is worth less too, except manuals and reverts: those only link.
   */
  landTrick(id: string, opts: { name?: string; points?: number; extraIds?: string[] } = {}): LandedTrick {
    const repeats = this.chain.filter(t => t.ids[0] === id).length;
    const base = opts.points ?? this.getBaseScore(id);
    const link = isLink(id), worth = Math.pow(0.5, repeats) * (link ? 1 : this.staleness.factor(id));
    const trick: LandedTrick = {
      ids: [id, ...(opts.extraIds ?? [])],
      name: opts.name ?? TRICKS[id]?.name ?? id,
      points: Math.round(base * worth * this.worth(id)),
      stale: !link && worth <= STALE_AT,
    };
    this.chain.push(trick);
    this.landed.push(trick);
    return trick;
  }

  /** A grind or manual still going on keeps earning */
  extend(points: number): void {
    const last = this.chain[this.chain.length - 1];
    if (last) last.points += points * this.worth(last.ids[0]);
  }

  /** Scores everything from one air: spins multiply and prefix the flips and grabs, and the landing weighs all of it */
  landAir(air: AirSummary, fakie: boolean, quality: LandingQuality = 'clean'): LandedTrick[] {
    const worth = QUALITY_WORTH[quality] * (fakie ? FAKIE_WORTH : 1);
    const halfTurns = air.airTurn ? 0 : air.halfTurns;
    const spin = spinTrick(halfTurns);
    const mult = SPIN_MULTIPLIER[Math.min(Math.abs(halfTurns), SPIN_MULTIPLIER.length - 1)];
    const prefix = (fakie ? 'Fakie ' : '') + (air.airTurn ? `${air.airTurn} ` : '') + (spin ? `${spin.name} ` : '');
    const lastGrab = [...air.airTricks].reverse().find(id => TRICKS[id]?.family === 'grab');

    if (air.airTricks.length > 0) {
      return air.airTricks.map((id, i) => {
        const late = i > 0 && TRICKS[id].family === 'flip';
        const ticks = id === lastGrab ? air.grabTicks * GRAB_TICK_POINTS : 0;
        return this.landTrick(id, {
          name: prefix + (late ? 'Late ' : '') + TRICKS[id].name,
          points: (this.getBaseScore(id) + ticks) * mult * worth * (late ? LATE_WORTH : 1),
          extraIds: [TRICKS[id].base, spin?.id].filter((x): x is string => !!x),
        });
      });
    }
    if (spin) return [this.landTrick(spin.id, { name: (fakie ? 'Fakie ' : '') + spin.name, points: spin.score * worth })];
    if (air.offPipe) return [this.landTrick('vert_air', { name: `${prefix}Air`, points: this.getBaseScore('vert_air') * worth })];
    if (air.ollied) return [this.landTrick('ollie', { name: (fakie ? 'Fakie ' : '') + 'Ollie', points: this.getBaseScore('ollie') * worth })];
    return [];
  }

  consumeLanded(): LandedTrick[] {
    const l = this.landed;
    this.landed = [];
    return l;
  }

  /** A bailed combo paid nothing, so its tricks do not wear */
  bail(): number { this.reset(); return 0; }

  /** bonus: what the style rank multiplies it by */
  cashOut(bonus = 1): number {
    const score = Math.round(this.comboScore * bonus);
    for (const id of new Set(this.comboIds)) if (!isLink(id)) this.staleness.landed(id);
    this.reset();
    return score;
  }

  /** A new run: nothing is open and nothing is stale */
  startOver(): void {
    this.reset();
    this.staleness.reset();
  }

  private reset(): void {
    this.chain = [];
    this.landed = [];
  }
}
