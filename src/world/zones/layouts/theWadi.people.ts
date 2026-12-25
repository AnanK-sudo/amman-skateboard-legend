import type { PeopleLayout } from '@/world/people/walk';

/** The pavement outside, and the terrace */
const lane = (x1: number, x2: number, z: number, y: number): Array<[number, number, number]> => [[x1, y, z], [x2, y, z], [x2, y, z + 0.8], [x1, y, z + 0.8]];

export const THE_WADI_PEOPLE: PeopleLayout = {
  walkers: [
    { character: 'Character_Female_05', route: { points: lane(-34, -10, -33.6, 0.01), speed: 1.2 }, offset: 0 },
    { character: 'Character_Male_41', route: { points: lane(14, 40, -33.6, 0.01), speed: 1.4 }, offset: 6 },
    { character: 'Character_36_Female', route: { points: lane(-26, -10, 25.9, 1.26), speed: 1 }, offset: 3 },
  ],
  idlers: [
    { character: 'Character_Male_47', x: -30.6, z: 25.8, y: 1.26, rotY: Math.PI },
    { character: 'Character_29_Female', x: 5.6, z: 26, y: 1.26, rotY: Math.PI },
    { character: 'Character_06', x: 38.8, z: -4, y: 2.2, rotY: -Math.PI / 2 },
    { character: 'Character_Female_11', x: 38.8, z: -2.6, y: 2.2, rotY: -Math.PI / 2 },
    { character: 'Character_32', x: 38.9, z: 21.6, rotY: -Math.PI / 2 },
    { character: 'Character_12', x: -6.8, z: -26.6, rotY: 0.4 },
    { character: 'Character_Male_52', x: 7.2, z: -28.4, rotY: 0 },
  ],
};
