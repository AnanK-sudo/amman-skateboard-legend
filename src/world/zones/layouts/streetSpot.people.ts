import type { PeopleLayout } from '@/world/people/walk';

const SW = 0.25;
const lane = (x1: number, x2: number, z: number): [number, number, number][] => [[x1, SW, z], [x2, SW, z]];
/** The pavements along both sides of the block; the roads that cut them are lower, so nobody steps off */
const NORTH = { x0: -60, x1: 60, z0: -41, z1: -36, y: SW }, SOUTH = { x0: -60, x1: 60, z0: 36, z1: 41, y: SW };

export const STREET_SPOT_PEOPLE: PeopleLayout = {
  walkers: [
    { character: 'Character_06', route: { points: lane(-58, -45, -38.5), speed: 1.2 }, offset: 0, roam: NORTH },
    { character: 'Character_45_Female', route: { points: lane(-34, -5, -38.5), speed: 1.3 }, offset: 9, roam: NORTH },
    { character: 'Character_Male_35', route: { points: lane(0, 30, -38.5), speed: 1.4 }, offset: 4, roam: NORTH },
    { character: 'Character_Female_05', route: { points: lane(34, 58, -38.5), speed: 1.1 }, offset: 12, roam: NORTH },
    { character: 'Character_Male_41', route: { points: lane(-56, -20, 38.5), speed: 1.5 }, offset: 20, roam: SOUTH },
    { character: 'Character_32', route: { points: lane(-12, 20, 38.5), speed: 1.2 }, offset: 7, roam: SOUTH },
    { character: 'Character_Female_11', route: { points: lane(31, 58, 38.5), speed: 1.3 }, offset: 15, roam: SOUTH },
  ],
  idlers: [
    { character: 'Character_Male_52', x: -39.5, z: -38.4, y: SW, rotY: 0 },
    { character: 'Character_29_Female', x: -18, z: -39.8, y: SW, rotY: 0 },
    { character: 'Character_Male_47', x: 2, z: 39.8, y: SW, rotY: Math.PI },
    { character: 'Character_36_Female', x: 26, z: 38.6, y: SW, rotY: Math.PI },
    { character: 'Character_17_Police', x: 40, z: -2.5, rotY: Math.PI },
  ],
};
