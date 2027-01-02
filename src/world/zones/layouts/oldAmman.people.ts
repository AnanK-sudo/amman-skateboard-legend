import type { PeopleLayout } from '@/world/people/walk';

/** The edges of the square, clear of the lines people ride */
const NORTH = { x0: -28, x1: 28, z0: -28, z1: -15, y: 0 }, SOUTH = { x0: -27, x1: 27, z0: 16.5, z1: 25.5, y: 0 };

const pace = (x1: number, x2: number, z: number): Array<[number, number, number]> => [[x1, 0, z], [x2, 0, z]];

export const OLD_AMMAN_PEOPLE: PeopleLayout = {
  walkers: [
    { character: 'Character_31_Female', route: { points: pace(-22, 22, -16.4), speed: 1.1 }, offset: 0, roam: NORTH },
    { character: 'Character_Male_41', route: { points: pace(-18, 18, -16.4), speed: 1.3 }, offset: 30, roam: NORTH },
    { character: 'Character_30_Female', route: { points: pace(-22, 22, 19), speed: 1.2 }, offset: 10, roam: SOUTH },
    { character: 'Character_12', route: { points: pace(-20, 20, 19), speed: 1.0 }, offset: 55, roam: SOUTH },
    { character: 'Character_33_Female', route: { points: pace(-26, 26, -26.2), speed: 1.0 }, offset: 20, roam: NORTH },
    { character: 'Character_05', route: { points: pace(-24, 24, -26.2), speed: 1.2 }, offset: 70, roam: NORTH },
  ],
  idlers: [
    { character: 'Character_29', x: -18.2, z: -18.4, rotY: Math.PI / 2 },
    { character: 'Character_29_Female', x: -5.8, z: -18.4, rotY: -Math.PI / 2 },
    { character: 'Character_Male_41', x: -4.9, z: -26.9, rotY: 0 },
    { character: 'Character_46_Female', x: 5.6, z: -26.9, rotY: 0 },
    { character: 'Character_08', x: -1.1, z: 25.2, rotY: Math.PI },
    { character: 'Character_31', x: 29.4, z: -6.5, rotY: -Math.PI / 2 },
  ],
};
