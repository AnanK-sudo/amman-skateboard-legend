import { MEDAL_TARGETS } from '../boards/medals';

/** Scores to reach in one two-minute run: the medals of the boards, so the goals page and the result screen agree */
export const RUN_TIERS: Record<string, readonly number[]> = MEDAL_TARGETS;

/** How many of a zone's scores this one reaches */
export function tierOf(zone: string, score: number): number {
  return (RUN_TIERS[zone] ?? []).filter((t) => score >= t).length;
}
