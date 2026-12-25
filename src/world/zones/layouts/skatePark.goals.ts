import type { ZoneGoals } from './goals';

export const SKATE_PARK_GOALS: ZoneGoals = {
  letters: [
    // Off the launch ramp, on the way to the fence
    { x: 11, y: 3.4, z: 15 },
    // Along the middle rail
    { x: 6, y: 2.2, z: 3 },
    // Above the coping of the quarter pipe nearest the platform
    { x: 18.6, y: 4.6, z: -6 },
    // Off the platform, over the down rail
    { x: 7.5, y: 3.6, z: -10.4 },
    // The far wall of the bowl, away from everything else
    { x: -24.8, y: 4.4, z: 0 },
  ],
  // Out of the gate and round the far side of a parked car
  tape: { x: 10, y: 1, z: 35.9, label: 'كوكتيل ٩٤', title: 'Cocktail 94', hint: 'Fell out of somebody\'s car' },
};
