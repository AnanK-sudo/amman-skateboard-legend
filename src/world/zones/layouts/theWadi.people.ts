import type { Spot } from '@/world/people/Crowd';
import type { PeopleLayout } from '@/world/people/walk';

/** The pavement outside, and the terrace */
const lane = (x1: number, x2: number, z: number, y: number): Array<[number, number, number]> => [[x1, y, z], [x2, y, z], [x2, y, z + 0.8], [x1, y, z + 0.8]];

const OUTSIDE = { x0: -50, x1: 50, z0: -35.2, z1: -31.2, y: 0.01 };

export const THE_WADI_PEOPLE: PeopleLayout = {
  walkers: [
    { character: 'Character_Female_05', route: { points: lane(-34, -10, -33.6, 0.01), speed: 1.2 }, offset: 0, roam: OUTSIDE },
    { character: 'Character_Male_41', route: { points: lane(14, 40, -33.6, 0.01), speed: 1.4 }, offset: 6, roam: OUTSIDE },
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

/** Heads in the back row between those in front. Uneven, as people stand */
const rows = (n: number, at: (along: number, back: number) => [x: number, z: number], y: number, rotY: number): Spot[] =>
  Array.from({ length: n }, (_, i) => {
    const [x, z] = at(i + 0.16 * Math.sin(i * 2.4), (i % 2) * 0.85 + 0.18 * Math.sin(i * 4.1));
    return { x, y, z, rotY };
  });

const DECK = 2.2, TERRACE = 1.26;

/** Against the walls behind the bowl, and between the benches at the back of the terrace: nowhere a line goes */
export const THE_WADI_CROWD: readonly Spot[] = [
  ...rows(28, (a, b) => [13.4 + a * 0.85, -26.7 - b], DECK, 0),
  ...rows(16, (a, b) => [38.7 + b, -22.5 + a * 1.1], DECK, -Math.PI / 2),
  ...rows(4, (a) => [-26.6 + a * 1.15, 26.9], TERRACE, Math.PI),
  ...rows(5, (a) => [-15.8 + a * 1.2, 26.9], TERRACE, Math.PI),
];
