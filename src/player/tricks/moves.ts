/**
 * The K moves. Where the rider is picks the move, and a full special meter swaps in its signature version.
 * Scores and names are in the catalog; this is how long each takes and how the body turns.
 */
export type MovePlace = 'bigAir' | 'bigAirTwist' | 'bigAirForward' | 'bigAirRoll' | 'lip' | 'lipForward' | 'lipSide' | 'rail' | 'ollie' | 'ollieForward' | 'ollieSide';

export interface MoveDef {
  /** Shortest time it can be done in; with less air than this left it is refused */
  min: number;
  /** With plenty of air it takes this long */
  max: number;
  /** Somersaults, backward; below 0 forward */
  flips?: number;
  /** Turns over the side, like a barrel */
  rolls?: number;
  /** Half turns of rider and board together */
  halfTurns?: number;
  /** Radians the whole rider lays over to the side at the middle of the move */
  layOver?: number;
  /** Turns of the rider over the board, which does not turn with them */
  bodyTurns?: number;
  /** Held upside down on one hand on the coping */
  plant?: boolean;
}

export const MOVES: Record<string, MoveDef> = {
  backflip:      { min: 0.6,  max: 1.0,  flips: 1 },
  mctwist:       { min: 0.75, max: 1.15, flips: 1, halfTurns: 3 },
  front_flip:    { min: 0.6,  max: 1.0,  flips: -1 },
  barrel_roll:   { min: 0.65, max: 1.05, rolls: 1 },
  // Kicked off a wall, which throws no higher than an ollie
  wall_flip:     { min: 0.45, max: 0.7,  flips: 1 },
  handplant:     { min: 0.95, max: 0.95, plant: true, halfTurns: 1 },
  andrecht:      { min: 0.95, max: 0.95, plant: true, halfTurns: 1 },
  eggplant:      { min: 1.05, max: 1.05, plant: true, halfTurns: 1 },
  body_varial:   { min: 0.36, max: 0.6,  bodyTurns: 1 },
  // One foot off, the other holds the board
  ollie_north:   { min: 0.3,  max: 0.6 },
  ollie_south:   { min: 0.3,  max: 0.6 },
  seven_hills:   { min: 0.85, max: 1.3,  flips: 2 },
  amman_900:     { min: 0.85, max: 1.3,  halfTurns: 5, layOver: 0.9 },
  citadel_plant: { min: 1.45, max: 1.45, plant: true, halfTurns: 3 },
  qahwa_flip:    { min: 0.5,  max: 0.75, bodyTurns: 1 },
};

const AT: Record<MovePlace, [normal: string, signature: string]> = {
  bigAir:      ['backflip', 'seven_hills'],
  bigAirTwist: ['mctwist', 'amman_900'],
  bigAirForward: ['front_flip', 'seven_hills'],
  bigAirRoll:  ['barrel_roll', 'amman_900'],
  lip:         ['handplant', 'citadel_plant'],
  lipForward:  ['eggplant', 'citadel_plant'],
  lipSide:     ['andrecht', 'citadel_plant'],
  rail:        ['bluntslide', 'darkslide'],
  ollie:       ['body_varial', 'qahwa_flip'],
  ollieForward: ['ollie_north', 'qahwa_flip'],
  ollieSide:   ['ollie_south', 'qahwa_flip'],
};

export function moveFor(place: MovePlace, signature: boolean): string { return AT[place][signature ? 1 : 0]; }

const SIGNATURES = new Set(Object.values(AT).map((m) => m[1]));
export const isSignature = (id: string): boolean => SIGNATURES.has(id);

const clamp01 = (t: number): number => Math.min(Math.max(t, 0), 1);
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Share of the turning done: a short wind-up, and square again a little before the end to spot the landing */
export function moveTurned(progress: number): number {
  return smooth(clamp01((progress - 0.05) / 0.82));
}

export interface BodyTurn {
  /** Radians backward about the side axis */
  pitch: number;
  /** Radians over to the side */
  roll: number;
  /** Radians of the rider alone, over the board */
  body: number;
  /** Metres the whole rider is above where they would be */
  raise: number;
  /** 0 to 1: how firmly the hand is on the coping */
  plant: number;
}

const NONE: BodyTurn = { pitch: 0, roll: 0, body: 0, raise: 0, plant: 0 };
/** Not quite upside down: the legs stay over the deck side */
const PLANT_PITCH = 2.85;
const PLANT_RAISE = -0.3;

export function bodyTurn(id: string, progress: number): BodyTurn {
  const m = MOVES[id];
  if (!m) return NONE;
  const s = moveTurned(progress);
  if (m.plant) {
    const up = smooth(clamp01(progress / 0.32)) * (1 - smooth(clamp01((progress - 0.66) / 0.3)));
    return { ...NONE, pitch: PLANT_PITCH * up, raise: PLANT_RAISE * up, plant: smooth(clamp01((up - 0.45) / 0.4)) };
  }
  return {
    ...NONE,
    pitch: (m.flips ?? 0) * Math.PI * 2 * s,
    roll: (m.layOver ?? 0) * Math.sin(Math.PI * s) + (m.rolls ?? 0) * Math.PI * 2 * s,
    body: (m.bodyTurns ?? 0) * Math.PI * 2 * s,
  };
}
