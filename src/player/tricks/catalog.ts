export type Family = 'ollie' | 'flip' | 'grab' | 'grind' | 'stall' | 'air' | 'step' | 'slide' | 'manual' | 'revert' | 'spin' | 'move';

/** Direction held at the moment the trick button is pressed */
export type Dir = 'none' | 'W' | 'S' | 'A' | 'D' | 'WA' | 'WD' | 'SA' | 'SD';

export interface FlipMotion {
  /** Turns around the board's long axis (kickflip +, heelflip -) */
  flip: number;
  /** Turns around the vertical axis (backside +) */
  shove: number;
  /** Turns end over end around the back foot (impossible) */
  wrap: number;
}

export interface GrindAngle {
  /** Turns around the vertical axis relative to the rail */
  yaw: number;
  /** Radians, nose up */
  pitch: number;
  /** Radians, toe edge down */
  roll: number;
  /** Metres the board sits back along its own length, so its nose (+) or tail (-) is on the rail */
  slide: number;
  /** Board upside down, the rider standing on its underside */
  dark?: boolean;
}

export interface TrickDef {
  id: string;
  name: string;
  family: Family;
  dir?: Dir;
  score: number;
  flip?: FlipMotion;
  /** The single flip a double or triple is made of */
  base?: string;
  grind?: GrindAngle;
  /** Which hand grabs and where, for the grab pose */
  grab?: { hand: 'front' | 'back'; spot: 'toe' | 'heel' | 'nose' | 'tail' };
}

const flip = (id: string, name: string, dir: Dir, score: number, m: Partial<FlipMotion>): TrickDef =>
  ({ id, name, family: 'flip', dir, score, flip: { flip: 0, shove: 0, wrap: 0, ...m } });
const grab = (id: string, name: string, dir: Dir, score: number, hand: 'front' | 'back', spot: 'toe' | 'heel' | 'nose' | 'tail'): TrickDef =>
  ({ id, name, family: 'grab', dir, score, grab: { hand, spot } });
const grind = (id: string, name: string, dir: Dir, score: number, g: Partial<GrindAngle>): TrickDef =>
  ({ id, name, family: 'grind', dir, score, grind: { yaw: 0, pitch: 0, roll: 0, slide: 0, ...g } });

const stall = (id: string, name: string, dir: Dir, score: number): TrickDef => ({ id, name, family: 'stall', dir, score });

const move = (id: string, name: string, score: number): TrickDef => ({ id, name, family: 'move', score });

const LIST: TrickDef[] = [
  { id: 'ollie', name: 'Ollie', family: 'ollie', score: 50 },

  flip('kickflip',     'Kickflip',     'none', 200, { flip: 1 }),
  flip('impossible',   'Impossible',   'W',    400, { wrap: 1 }),
  flip('heelflip',     'Heelflip',     'S',    200, { flip: -1 }),
  flip('pop_shove_it', 'Pop Shove-it', 'A',    150, { shove: 0.5 }),
  flip('shove_it_360', '360 Shove-it', 'D',    300, { shove: 1 }),
  flip('varial_flip',  'Varial Flip',  'WA',   300, { flip: 1, shove: 0.5 }),
  flip('tre_flip',     '360 Flip',     'WD',   450, { flip: 1, shove: 1 }),
  flip('hardflip',     'Hardflip',     'SA',   400, { flip: 1, shove: -0.5 }),
  flip('laser_flip',   'Laser Flip',   'SD',   500, { flip: -1, shove: -1 }),

  grab('indy',      'Indy',      'none', 200, 'back',  'toe'),
  grab('nosegrab',  'Nosegrab',  'W',    200, 'front', 'nose'),
  grab('tailgrab',  'Tailgrab',  'S',    200, 'back',  'tail'),
  grab('melon',     'Melon',     'A',    200, 'front', 'heel'),
  grab('method',    'Method',    'D',    250, 'front', 'heel'),
  grab('stalefish', 'Stalefish', 'SD',   250, 'back',  'heel'),
  // With a foot, or both, off the board
  grab('judo',      'Judo',      'WA',   350, 'front', 'heel'),
  grab('benihana',  'Benihana',  'SA',   350, 'back',  'tail'),
  grab('airwalk',   'Airwalk',   'WD',   400, 'front', 'nose'),

  grind('fifty_fifty', '50-50',      'none', 500, {}),
  grind('nosegrind',   'Nosegrind',  'W',    600, { pitch: -0.22 }),
  grind('five_o',      '5-0',        'S',    550, { pitch: 0.22 }),
  grind('boardslide',  'Boardslide', 'A',    500, { yaw: 0.25 }),
  grind('lipslide',    'Lipslide',   'D',    600, { yaw: -0.25 }),
  grind('crooked',     'Crooked',    'WA',   650, { pitch: -0.18, yaw: 0.06 }),
  grind('smith',       'Smith',      'SD',   650, { pitch: 0.14, roll: 0.35 }),
  grind('noseslide',   'Noseslide',  'WD',   600, { yaw: 0.25, pitch: -0.08, slide: 0.32 }),
  grind('tailslide',   'Tailslide',  'SA',   650, { yaw: -0.25, pitch: 0.08, slide: -0.32 }),

  // On the coping: where the board and the body are is in stalls.ts
  stall('axle_stall',     'Axle Stall',      'none', 300),
  stall('rock_to_fakie',  'Rock to Fakie',   'W',    350),
  stall('tail_stall',     'Tail Stall',      'S',    400),
  stall('smith_stall',    'Smith Stall',     'A',    500),
  stall('feeble_stall',   'Feeble Stall',    'D',    500),
  stall('nose_stall',     'Nose Stall',      'WA',   450),
  stall('disaster',       'Disaster',        'WD',   600),
  stall('blunt_to_fakie', 'Blunt to Fakie',  'SA',   700),
  stall('pivot_to_fakie', 'Pivot to Fakie',  'SD',   400),

  { id: 'manual',      name: 'Manual',      family: 'manual', dir: 'none', score: 100 },
  { id: 'nose_manual', name: 'Nose Manual', family: 'manual', dir: 'W',    score: 150 },
  { id: 'one_foot_manual', name: 'One-Foot Manual', family: 'manual', score: 250 },
  { id: 'one_foot_nose', name: 'One-Foot Nose Manual', family: 'manual', score: 300 },
  { id: 'pivot',       name: 'Pivot',       family: 'manual', score: 200 },
  { id: 'wallride',    name: 'Wall Ride',   family: 'grind', score: 500 },
  { id: 'revert',      name: 'Revert',      family: 'revert', score: 100 },

  // A foot on the ground: L before leaving it
  { id: 'boneless', name: 'Boneless', family: 'step', dir: 'none', score: 350 },
  { id: 'no_comply', name: 'No Comply', family: 'step', dir: 'S', score: 300 },
  // Off the board, which rolls on under it; worth more with something jumped
  { id: 'hippie', name: 'Hippie Jump', family: 'step', dir: 'A', score: 300 },
  { id: 'hippie_over', name: 'Hippie Jump Over', family: 'step', score: 800 },
  { id: 'fastplant', name: 'Fastplant', family: 'step', dir: 'D', score: 400 },
  { id: 'wallie', name: 'Wallie', family: 'step', score: 450 },
  { id: 'wallplant', name: 'Wallplant', family: 'step', score: 600 },
  { id: 'powerslide', name: 'Powerslide', family: 'slide', score: 150 },

  { id: 'vert_air', name: 'Air', family: 'air', score: 200 },
  { id: 'drop_in', name: 'Drop In', family: 'air', score: 100 },

  { id: 'spin_180', name: '180', family: 'spin', score: 250 },
  { id: 'spin_360', name: '360', family: 'spin', score: 400 },
  { id: 'spin_540', name: '540', family: 'spin', score: 600 },
  { id: 'spin_720', name: '720', family: 'spin', score: 900 },
  { id: 'spin_900', name: '900', family: 'spin', score: 1300 },

  // K moves: see moves.ts
  move('backflip', 'Backflip', 1000),
  move('mctwist', 'McTwist', 1500),
  move('front_flip', 'Front Flip', 1200),
  move('barrel_roll', 'Barrel Roll', 1400),
  move('wall_flip', 'Wall Flip', 900),
  move('handplant', 'Handplant', 800),
  move('andrecht', 'Andrecht', 950),
  move('eggplant', 'Eggplant', 1100),
  move('body_varial', 'Body Varial', 600),
  move('ollie_north', 'Ollie North', 500),
  move('ollie_south', 'Ollie South', 500),
  { id: 'bluntslide', name: 'Bluntslide', family: 'grind', score: 800, grind: { yaw: 0.25, pitch: 0.62, roll: 0, slide: -0.3 } },
  // Signature moves, from a full special meter
  move('seven_hills', 'Seven Hills', 4000),
  move('amman_900', 'Amman 900', 5000),
  move('citadel_plant', 'Citadel Plant', 3500),
  move('qahwa_flip', 'Qahwa Flip', 3000),
  { id: 'darkslide', name: 'Downtown Darkslide', family: 'grind', score: 3500, grind: { yaw: 0.25, pitch: 0, roll: 0, slide: 0, dark: true } },
];

/** J again in the middle of a flip adds a turn: worth more than the same flip twice, and slower */
const MORE_TURNS: [turns: number, word: string, worth: number][] = [[2, 'Double', 2.25], [3, 'Triple', 4]];
for (const t of LIST.filter((d) => d.family === 'flip')) {
  for (const [n, word, worth] of MORE_TURNS) {
    const m = t.flip!;
    LIST.push({ id: `${t.id}_${n}`, name: `${word} ${t.name}`, family: 'flip', base: t.id, score: Math.round(t.score * worth / 50) * 50, flip: { flip: m.flip * n, shove: m.shove * n, wrap: m.wrap * n } });
  }
}

export const TRICKS: Record<string, TrickDef> = Object.fromEntries(LIST.map(t => [t.id, t]));
export const TRICK_LIST: readonly TrickDef[] = LIST;

/** The same flip with one more turn, or null after three */
export function withMoreTurns(id: string): string | null {
  const next = /_2$/.test(id) ? id.replace(/_2$/, '_3') : `${id}_2`;
  return TRICKS[next] ? next : null;
}

export function trickFor(family: Family, dir: Dir): TrickDef | null {
  return LIST.find(t => t.family === family && t.dir === dir) ?? null;
}

const SPINS = ['', 'spin_180', 'spin_360', 'spin_540', 'spin_720', 'spin_900'];

/** Spin ids by half turns; more than 5 still count as a 900 */
export function spinTrick(halfTurns: number): TrickDef | null {
  const n = Math.min(Math.abs(halfTurns), 5);
  return n === 0 ? null : TRICKS[SPINS[n]];
}

export const SPIN_MULTIPLIER = [1, 1.5, 2, 3, 4, 5];

/** Held grabs add this many points per tenth of a second */
export const GRAB_TICK_POINTS = 50;
