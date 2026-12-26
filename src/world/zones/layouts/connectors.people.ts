import type { PeopleLayout } from '@/world/people/walk';

/** Over a zebra crossing and back: x, the two kerbs, and which lights */
const over = (character: string, x: number, from: number, to: number, crossing: number, speed: number): PeopleLayout['walkers'][number] =>
  ({ character, route: { points: [[x, 0, from], [x, 0, to]], speed }, offset: 0, crossing });

export const CONNECTORS_PEOPLE: PeopleLayout = {
  walkers: [
    over('Character_Male_45', 66.2, 19.6, 36.6, 0, 1.75), over('Character_38_Female', 67.8, 36.6, 19.6, 0, 1.65), over('Character_Male_36', 67, 19.2, 37, 0, 1.9),
    over('Character_Male_44', -66.2, -36.6, -19.4, 1, 1.75), over('Character_Female_12', -67.8, -19.4, -36.6, 1, 1.65),
  ],
  idlers: [],
};
