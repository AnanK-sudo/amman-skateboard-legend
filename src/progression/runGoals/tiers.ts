/** Scores to reach in one two-minute run. Nothing else knows these numbers, so they can be pointed at another list */
export const RUN_TIERS: Record<string, [number, number, number]> = {
  skate_park: [8000, 25000, 60000],
  street: [12000, 35000, 80000],
  old_amman: [15000, 45000, 100000],
};

/** How many of a zone's three scores this one reaches */
export function tierOf(zone: string, score: number): number {
  return (RUN_TIERS[zone] ?? []).filter((t) => score >= t).length;
}
