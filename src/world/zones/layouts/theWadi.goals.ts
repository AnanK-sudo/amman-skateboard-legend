import type { ZoneGoals } from './goals';

export const THE_WADI_GOALS: ZoneGoals = {
  letters: [
    // Over the seven stairs, off the terrace
    { x: -1, y: 3.7, z: 14.6 },
    // Over the middle of the funbox
    { x: -14, y: 4, z: -3.6 },
    // Above the coping of the pocket, on the west side
    { x: -35.6, y: 4.6, z: -14 },
    // Over the volcano in the bowl
    { x: 26, y: 3.6, z: -11 },
    // High over the east side of the vert ramp
    { x: 34.4, y: 4.9, z: 20.5 },
  ],
  // Out of the gate, behind the parked cars
  tape: { x: 12, y: 1, z: -40.2, label: 'رحلة البتراء ٨٩', title: 'Petra Trip 89', hint: 'Left on the road by a tourist bus' },
};
