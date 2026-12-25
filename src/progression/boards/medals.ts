export const MEDALS = ['bronze', 'silver', 'gold', 'legend'] as const;
export type Medal = (typeof MEDALS)[number];
export const MEDAL_NAMES: Record<Medal, string> = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', legend: 'Legend' };

/**
 * Points in a two-minute run for each medal, in the order of MEDALS.
 * A combo is worth its points times the different tricks in it, so scores grow with the square of a line's length:
 * - bronze, a beginner: single flips and short grinds, 200 to 700 each, about ten of them
 * - silver, decent: three tricks linked, about 3,000 a combo
 * - gold, good: five or six different tricks held together with a manual, 10,000 and more a combo
 * - legend, very good: two or three lines of eight to ten, with a signature move in one
 * The goals rise the same way, 5,000 in the park, 10,000 downtown and in the Wadi and 20,000 in Old Amman, and so do the targets.
 * tests/progression/boards/medals.test.ts plays these four runs with the real trick scores.
 */
export const MEDAL_TARGETS: Record<string, readonly [number, number, number, number]> = {
  skate_park: [3000, 12000, 35000, 100000],
  street: [4000, 15000, 45000, 120000],
  old_amman: [5000, 18000, 55000, 140000],
  wadi: [4000, 16000, 50000, 130000],
};

export const targetsOf = (zone: string): readonly number[] => MEDAL_TARGETS[zone] ?? MEDAL_TARGETS.skate_park;

export interface MedalStanding {
  medal: Medal | null;
  /** The one above, and the points still missing; null with the top one won */
  next: { medal: Medal; points: number } | null;
}

export function standing(zone: string, score: number): MedalStanding {
  const targets = targetsOf(zone), won = targets.filter((t) => score >= t).length;
  return {
    medal: won ? MEDALS[won - 1] : null,
    next: won < MEDALS.length ? { medal: MEDALS[won], points: targets[won] - score } : null,
  };
}
