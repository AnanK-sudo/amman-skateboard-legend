import type { PeopleLayout } from '@/world/people/walk';

const SIDEWALK_Y = 0.02;
const lane = (x1: number, x2: number, z: number): Array<[number, number, number]> => [
  [x1, SIDEWALK_Y, z], [x2, SIDEWALK_Y, z], [x2, SIDEWALK_Y, z + 0.8], [x1, SIDEWALK_Y, z + 0.8],
];

/** The pavement outside the gate */
const OUTSIDE = { x0: -27, x1: 27, z0: 28.5, z1: 33, y: SIDEWALK_Y };

export const SKATE_PARK_PEOPLE: PeopleLayout = {
  walkers: [
    { character: 'Character_Female_03', route: { points: lane(-24, -6, 30.1), speed: 1.2 }, offset: 0, roam: OUTSIDE },
    { character: 'Character_Male_35', route: { points: lane(6, 24, 30.1), speed: 1.4 }, offset: 4, roam: OUTSIDE },
    { character: 'Character_45_Female', route: { points: lane(-18, 18, 30.3), speed: 1.1 }, offset: 12, roam: OUTSIDE },
  ],
  idlers: [
    { character: 'Character_06', x: -20.5, z: -18, rotY: Math.PI / 2 },
    { character: 'Character_12', x: 20.5, z: -17.5, rotY: -Math.PI / 2 },
    { character: 'Character_Female_07', x: -20.5, z: 18, rotY: Math.PI / 2 },
    { character: 'Character_09', x: 20.5, z: 18, rotY: -Math.PI / 2 },
    { character: 'Character_Female_10', x: -17, z: 21.5, rotY: Math.PI },
    { character: 'Character_14', x: 17, z: 21.5, rotY: Math.PI },
    { character: 'Character_30_Female', x: -24.5, z: 10, rotY: Math.PI / 2 },
    { character: 'Character_17_Police', x: -1.8, z: 26.2, rotY: Math.PI },
  ],
};
