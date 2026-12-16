import { TRICKS } from '@/player/tricks/catalog';
import { MOVES } from '@/player/tricks/moves';

/** How much show a moment gets. If everything is big, nothing is */
export type ImpactLevel = 'small' | 'medium' | 'big';

/** This many different tricks in a combo make each further one hit harder */
export const HARD_COMBO = 4;

/** Half turns that make any trick off a quarter pipe a big one */
const BIG_SPIN = 3;
const BIG_MOVES = new Set(Object.keys(MOVES).filter((id) => id !== 'body_varial'));

export interface ImpactLanding {
  airTricks: string[];
  halfTurns: number;
  /** The air started off the face of a quarter pipe */
  offPipe: boolean;
}

export function landingLevel(l: ImpactLanding, differentTricks: number): ImpactLevel {
  if (l.airTricks.length === 0) return 'small';
  if (l.airTricks.some((id) => BIG_MOVES.has(id))) return 'big';
  if (l.offPipe && Math.abs(l.halfTurns) >= BIG_SPIN) return 'big';
  if (l.airTricks.some((id) => TRICKS[id]?.base || TRICKS[id]?.family === 'move')) return 'medium';
  if (l.offPipe && l.airTricks.some((id) => TRICKS[id]?.family === 'grab')) return 'medium';
  return differentTricks >= HARD_COMBO ? 'medium' : 'small';
}
