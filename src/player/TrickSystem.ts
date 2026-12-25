import { TRICKS, GRAB_TICK_POINTS, SPIN_MULTIPLIER, spinTrick } from './tricks/catalog';

export interface LandedTrick {
  /** Catalog ids it counts as, for challenges and stats (a 360 kickflip is kickflip and spin_360) */
  ids: string[];
  name: string;
  points: number;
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

export class TrickSystem {
  private chain: LandedTrick[] = [];
  private landed: LandedTrick[] = [];

  get comboActive(): boolean { return this.chain.length > 0; }
  /** Different tricks, so repeating one trick never raises it */
  get comboMultiplier(): number { return new Set(this.chain.map(t => t.ids[0])).size; }
  /** What the multiplier would be with this trick landed too */
  multiplierWith(id: string): number { return new Set([...this.chain.map(t => t.ids[0]), id]).size; }
  get manualsInCombo(): number { return this.chain.filter(t => TRICKS[t.ids[0]]?.family === 'manual').length; }
  get comboScore(): number { return Math.round(this.chain.reduce((s, t) => s + t.points, 0)) * this.comboMultiplier; }
  /** What was landed, one id a trick, for the special meter */
  get comboIds(): string[] { return this.chain.map(t => t.ids[0]); }
  get comboChain(): string[] { return this.chain.map(t => t.name); }

  getBaseScore(id: string): number { return TRICKS[id]?.score ?? 0; }

  /** Adds a trick to the combo; a trick repeated in the same combo scores half each time and does not raise the multiplier */
  landTrick(id: string, opts: { name?: string; points?: number; extraIds?: string[] } = {}): LandedTrick {
    const repeats = this.chain.filter(t => t.ids[0] === id).length;
    const base = opts.points ?? this.getBaseScore(id);
    const trick: LandedTrick = {
      ids: [id, ...(opts.extraIds ?? [])],
      name: opts.name ?? TRICKS[id]?.name ?? id,
      points: Math.round(base * Math.pow(0.5, repeats)),
    };
    this.chain.push(trick);
    this.landed.push(trick);
    return trick;
  }

  /** A grind or manual still going on keeps earning */
  extend(points: number): void {
    const last = this.chain[this.chain.length - 1];
    if (last) last.points += points;
  }

  /** Scores everything from one clean air: spins multiply and prefix the flips and grabs */
  landAir(air: AirSummary, fakie: boolean): LandedTrick[] {
    const halfTurns = air.airTurn ? 0 : air.halfTurns;
    const spin = spinTrick(halfTurns);
    const mult = SPIN_MULTIPLIER[Math.min(Math.abs(halfTurns), SPIN_MULTIPLIER.length - 1)];
    const prefix = (fakie ? 'Fakie ' : '') + (air.airTurn ? `${air.airTurn} ` : '') + (spin ? `${spin.name} ` : '');
    const lastGrab = [...air.airTricks].reverse().find(id => TRICKS[id]?.family === 'grab');

    if (air.airTricks.length > 0) {
      return air.airTricks.map(id => {
        const ticks = id === lastGrab ? air.grabTicks * GRAB_TICK_POINTS : 0;
        return this.landTrick(id, {
          name: prefix + TRICKS[id].name,
          points: (this.getBaseScore(id) + ticks) * mult,
          extraIds: [TRICKS[id].base, spin?.id].filter((x): x is string => !!x),
        });
      });
    }
    if (spin) return [this.landTrick(spin.id, { name: (fakie ? 'Fakie ' : '') + spin.name })];
    if (air.offPipe) return [this.landTrick('vert_air', { name: `${prefix}Air` })];
    if (air.ollied) return [this.landTrick('ollie', { name: (fakie ? 'Fakie ' : '') + 'Ollie' })];
    return [];
  }

  consumeLanded(): LandedTrick[] {
    const l = this.landed;
    this.landed = [];
    return l;
  }

  bail(): number { this.reset(); return 0; }

  cashOut(): number {
    const score = this.comboScore;
    this.reset();
    return score;
  }

  private reset(): void {
    this.chain = [];
    this.landed = [];
  }
}
