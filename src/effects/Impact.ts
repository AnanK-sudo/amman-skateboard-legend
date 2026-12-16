import { TRICKS } from '@/player/tricks/catalog';

/** How much show a moment gets. If everything is big, nothing is */
export type ImpactLevel = 'small' | 'medium' | 'big';

/** This many different tricks in a combo make each further one hit harder */
export const HARD_COMBO = 4;

export interface ImpactLanding {
  airTricks: string[];
  halfTurns: number;
  /** The air started off the face of a quarter pipe */
  offPipe: boolean;
}

export function landingLevel(l: ImpactLanding, differentTricks: number): ImpactLevel {
  if (l.airTricks.length === 0) return 'small';
  if (l.offPipe && l.halfTurns !== 0) return 'big';
  if (l.offPipe && l.airTricks.some((id) => TRICKS[id]?.family === 'grab')) return 'medium';
  return differentTricks >= HARD_COMBO ? 'medium' : 'small';
}
