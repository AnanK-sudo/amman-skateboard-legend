import { SKATE_PARK_GOALS } from './skatePark.goals';
import { STREET_SPOT_GOALS } from './streetSpot.goals';
import { OLD_AMMAN_GOALS } from './oldAmman.goals';
import { THE_WADI_GOALS } from './theWadi.goals';

/** Middle of a thing to collect, in the zone's own coordinates */
export interface GoalPoint { x: number; y: number; z: number }

/** What hangs in a zone during a two-minute run. Every point is ridden to in tests/world/runGoals.test.ts */
export interface ZoneGoals {
  /** A, M, M, A, N */
  letters: [GoalPoint, GoalPoint, GoalPoint, GoalPoint, GoalPoint];
  tape: GoalPoint & {
    /** Written on it, in Arabic, and what the goals screen calls it */
    label: string;
    title: string;
    /** All the goals screen says until it is found */
    hint: string;
  };
}

export const ZONE_GOALS: Record<string, ZoneGoals> = {
  skate_park: SKATE_PARK_GOALS,
  street: STREET_SPOT_GOALS,
  old_amman: OLD_AMMAN_GOALS,
  wadi: THE_WADI_GOALS,
};
