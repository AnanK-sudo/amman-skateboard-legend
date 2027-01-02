import { TRICKS } from '../tricks/catalog';
import { BOARD } from '../board/BoardMesh';

export type Spot = 'toe' | 'heel' | 'nose' | 'tail';
type Hand = 'front' | 'back';

/** Which hand holds the board where, and from when to when: shares of the trick at which it sets off, has it, lets go and is back */
interface Grip { front?: Spot; back?: Spot; at: [reach: number, hold: number, drop: number, off: number] }

const HELD: Grip['at'] = [0.08, 0.2, 0.74, 0.88];
const GRIPS: Record<string, Grip> = {
  boneless: { back: 'toe', at: [0, 0.1, 0.62, 0.78] },
  backflip: { back: 'toe', at: HELD },
  mctwist: { front: 'heel', at: HELD },
  seven_hills: { front: 'toe', back: 'toe', at: HELD },
  amman_900: { back: 'toe', at: HELD },
  handplant: { front: 'toe', at: HELD },
};
for (const { id, family, grab } of Object.values(TRICKS)) if (family === 'grab') GRIPS[id] = { [grab!.hand]: grab!.spot, at: [0.1, 0.25, 0.75, 0.9] };

const ease = (from: number, to: number, t: number): number => { const k = to > from ? Math.min(1, Math.max(0, (t - from) / (to - from))) : 1; return k * k * (3 - 2 * k); };

/** Where this hand should be holding the board just now and how firmly, 0 to 1; null for none */
export function gripOf(trick: string, t: number, hand: Hand): { spot: Spot; weight: number } | null {
  const g = GRIPS[trick], spot = g?.[hand];
  if (!spot) return null;
  const weight = ease(g.at[0], g.at[1], t) * (1 - ease(g.at[2], g.at[3], t));
  return weight > 0 ? { spot, weight } : null;
}

/** Off the edge, and up from it, to the wrist of a hand whose fingers are round the edge */
const OUT = 0.045, ABOVE = 0.075;
const EDGE = BOARD.WIDTH / 2, END = BOARD.LENGTH / 2 - 0.02, KICK = 0.055;

/** The edge the fingers go round, on the board of a regular rider: the nose is -x and the toes -z. out: away from the board there */
export function gripPoint(spot: Spot, hand: Hand): { wrist: [number, number, number]; out: [number, number, number] } {
  // Between the feet, each hand nearer its own
  const along = hand === 'front' ? -0.05 : 0.05, y = BOARD.DECK_TOP + ABOVE;
  switch (spot) {
    case 'toe': return { wrist: [along, y, -EDGE - OUT], out: [0, 0, -1] };
    case 'heel': return { wrist: [along, y, EDGE + OUT], out: [0, 0, 1] };
    case 'nose': return { wrist: [-END - OUT, y + KICK, 0], out: [-1, 0, 0] };
    case 'tail': return { wrist: [END + OUT, y + KICK, 0], out: [1, 0, 0] };
  }
}
