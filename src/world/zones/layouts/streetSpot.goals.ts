import type { ZoneGoals } from './goals';

export const STREET_SPOT_GOALS: ZoneGoals = {
  letters: [
    // Over the two dumpsters
    { x: -19.6, y: 3.7, z: 5 },
    // Down the eight stairs
    { x: 12, y: 3.5, z: -5.8 },
    // Along the long ledge
    { x: -7, y: 2.2, z: 8 },
    // Above the coping on the stair side of the half-pipe
    { x: 23, y: 4.5, z: -0.1 },
    // Across the road, over a bench in front of the shops
    { x: 6.5, y: 2.45, z: -37.6 },
  ],
  // On top of the painted wall
  tape: { x: -23, y: 3.45, z: 12.6, label: 'أفراح ٨٧', title: 'Weddings 87', hint: 'Up where only a wall ride gets you' },
};
