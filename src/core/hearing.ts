/** Metres sound goes in a second */
const SOUND = 343;
/** Past this a wall is too far off to be heard over the street */
const WALL_REACH = 22;
/** Level of what comes back off a wall right beside the board */
const LOUDEST = 0.7;
/** Never all in one ear: the other one hears it round the head */
const WIDEST = 0.8;
/** Something this close is all around the rider, not to one side */
const BESIDE = 4;

export interface Echo { seconds: number; level: number }

/** How late and how loud a sound comes back off a wall this many metres away; null for no wall */
export function echoOf(metres: number | null): Echo {
  if (metres === null || metres >= WALL_REACH) return { seconds: 0, level: 0 };
  return { seconds: (2 * metres) / SOUND, level: LOUDEST * (1 - metres / WALL_REACH) };
}

/** Which ear hears something at dx, dz from the rider, seen by a camera looking along lookX, lookZ: -1 left to 1 right */
export function panOf(dx: number, dz: number, lookX: number, lookZ: number): number {
  const far = Math.hypot(dx, dz), look = Math.hypot(lookX, lookZ);
  if (far < 1e-3 || look < 1e-3) return 0;
  // Right of the way the camera looks is (-lookZ, lookX)
  return WIDEST * ((-lookZ * dx + lookX * dz) / (far * look)) * Math.min(1, far / BESIDE);
}
