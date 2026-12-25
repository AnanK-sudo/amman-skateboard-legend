export const STAT_KEYS = ['speed', 'pop', 'spin', 'balance', 'flow'] as const;
export type StatKey = (typeof STAT_KEYS)[number];
/** Each from 1 to 10 */
export type RiderStats = Record<StatKey, number>;

/** What a trait may change. The value in NEUTRAL is the game as it is without any trait */
export interface TraitRules {
  /** Share of the special meter that survives a fall */
  meterKept: number;
  /** Seconds a manual stays put before it starts to tip */
  manualCalm: number;
  /** Speed lost while grinding */
  grindDrag: number;
  /** How far off a half turn still lands */
  crooked: number;
  /** Vehicles shove the rider aside and never knock them down */
  carProof: boolean;
  /** How big a drop the rider can take */
  drop: number;
  /** How fast grinds and manuals get harder while they last */
  tiring: number;
  /** How much of a flip has to be done at the landing */
  flipDone: number;
  /** Speed lost rolling on the flat */
  rolling: number;
  /** Time a fall takes, down and up again */
  getUp: number;
  /** Longest wall ride */
  wallTime: number;
  /** Pull of the ground in the air above a quarter pipe */
  pipeGravity: number;
  /** Speed at which a wall knocks the rider down */
  wallHit: number;
  /** How long after a landing a revert can come */
  revertLate: number;
}

/** What the game reads: factors on its own numbers. balance: how slowly the needle tips. pop: take-off speed */
export interface RiderTuning extends Readonly<RiderStats>, Readonly<TraitRules> {}

export interface RiderSheet { stats: RiderStats; trait: { text: string; rule: Partial<TraitRules> } }

/** The stat at which the game feels as it was tuned, and what each point away from it changes */
const EVEN = 5;
const PER_POINT = 0.025;
/** Points every rider has, so scores can be compared whoever set them */
export const STAT_TOTAL = EVEN * STAT_KEYS.length;

export const NEUTRAL: RiderTuning = {
  speed: 1, pop: 1, spin: 1, balance: 1, flow: 1,
  meterKept: 0, manualCalm: 0, grindDrag: 1, crooked: 1, carProof: false, drop: 1, tiring: 1,
  flipDone: 1, rolling: 1, getUp: 1, wallTime: 1, pipeGravity: 1, wallHit: 1, revertLate: 1,
};

const rider = (speed: number, pop: number, spin: number, balance: number, flow: number, text: string, rule: Partial<TraitRules>): RiderSheet =>
  ({ stats: { speed, pop, spin, balance, flow }, trait: { text, rule } });

/** By skin id, see skins.ts. Teta is who you start as and Original is alone on GitHub Pages: both are even all round */
export const RIDERS: Record<string, RiderSheet> = {
  //                  speed pop spin balance flow
  teta:        rider(5, 5, 5, 5, 5, 'Throws nothing away. Half the special meter survives a fall.', { meterKept: 0.5 }),
  jiddo:       rider(3, 3, 4, 9, 6, 'Has stood through worse. Manuals start dead steady.', { manualCalm: 1 }),
  street:      rider(7, 6, 5, 4, 3, 'Knows every ledge in town. Grinds slow down half as much.', { grindDrag: 0.5 }),
  punk:        rider(5, 7, 8, 2, 3, 'Straight is an opinion. Gets away with crooked landings.', { crooked: 4 / 3 }),
  police:      rider(8, 4, 3, 6, 4, 'Drivers know better. Cars push him aside, never down.', { carProof: true }),
  firefighter: rider(5, 8, 3, 6, 3, 'Used to ladders. Lands much bigger drops.', { drop: 1.4 }),
  doctor:      rider(4, 4, 5, 5, 7, 'Used to long shifts. Grinds and manuals tire her half as fast.', { tiring: 0.5 }),
  sheriff:     rider(6, 4, 7, 4, 4, 'Quick hands. Lands flips a touch before they finish.', { flipDone: 0.88 }),
  killer:      rider(2, 5, 4, 7, 7, 'Never hurries, never stops. Rolls twice as far on a push.', { rolling: 0.5 }),
  clown:       rider(4, 6, 9, 1, 5, 'Falls for a living. Back on his feet much sooner.', { getUp: 0.5 }),
  bear:        rider(6, 2, 4, 8, 5, 'Good claws. Holds on to a wall ride longer.', { wallTime: 1.5 }),
  alien:       rider(3, 9, 7, 3, 3, 'Never got used to gravity. Floats longer above a pipe.', { pipeGravity: 0.88 }),
  bigfoot:     rider(9, 5, 2, 5, 4, 'Walls come off worse. Takes a faster hit to knock down.', { wallHit: 1.4 }),
  original:    rider(5, 5, 5, 5, 5, 'Old school. A revert can come twice as late.', { revertLate: 2 }),
};

const factor = (stat: number): number => 1 + (stat - EVEN) * PER_POINT;

export function tune(stats: RiderStats, rule: Partial<TraitRules> = {}): RiderTuning {
  return {
    ...NEUTRAL, ...rule,
    speed: factor(stats.speed), spin: factor(stats.spin), balance: factor(stats.balance), flow: factor(stats.flow),
    // The stat is how high the ollie goes, which grows with the square of the take-off speed
    pop: Math.sqrt(factor(stats.pop)),
  };
}

/** Unknown riders skate as Original does */
export function sheetOf(id: string): RiderSheet { return RIDERS[id] ?? RIDERS.original; }

export function tuningOf(id: string): RiderTuning {
  const { stats, trait } = sheetOf(id);
  return tune(stats, trait.rule);
}
