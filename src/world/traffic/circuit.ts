import type { Bend } from './StreetPath';

/** Where the road ends in the east, and the line driven round it */
export const EAST_CIRCLE = { x: 238, z: 28, line: 9, road: 12.4, island: 4.6 };
/** The mouth of the road into it, both sides alike: metres from its middle along the road, and half its width there */
export const MOUTH: [number, number][] = [[-30, 4.5], [-24, 5.2], [-20, 7.2], [-17, 9], [-14, 10.5], [-11, 11.2], [-5, 11.4]];
/** The turning place in front of Old Amman's gate: painted on the road, as riders go straight over it */
export const WEST_CIRCLE = { x: -103.25, z: -28, line: 5.75, island: 2.4 };

const E = EAST_CIRCLE, W = WEST_CIRCLE;

/**
 * One line through the whole town, on the right all the way: west through downtown to Old Amman's gate, round and back, through downtown again,
 * east past the Skate Park, round the circle at the end of the road, and back. World coordinates
 */
export const CIRCUIT: Bend[] = [
  { x: 37.9, z: -32.5, r: 9 },
  { x: -57, z: -32.5, r: 30 }, { x: -73, z: -30.5, r: 30 },
  { x: -87, z: -30.5, r: 12 }, { x: -97, z: W.z - W.line, r: 12 },
  { x: W.x - W.line, z: W.z - W.line, r: W.line }, { x: W.x - W.line, z: W.z + W.line, r: W.line },
  { x: -97, z: W.z + W.line, r: 12 }, { x: -87, z: -25.5, r: 12 },
  { x: -52, z: -25.5, r: 7 }, { x: -52, z: 32.5, r: 9 },
  { x: 98, z: 32.5, r: 30 }, { x: 114, z: 30.3, r: 30 },
  { x: 213, z: 30.3, r: 12 }, { x: 226, z: E.z + E.line, r: 12 },
  { x: E.x + E.line, z: E.z + E.line, r: E.line }, { x: E.x + E.line, z: E.z - E.line, r: E.line },
  { x: 226, z: E.z - E.line, r: 12 }, { x: 213, z: 25.7, r: 12 },
  { x: 114, z: 25.7, r: 30 }, { x: 98, z: 25, r: 30 },
  { x: 37.9, z: 25, r: 7 },
];

export interface Stop { x: number; z: number; way: 'east' | 'west' }

/** Downtown twice, outside the Skate Park's gate both ways, and by Old Amman */
export const BUS_STOPS: Stop[] = [
  { x: -39.5, z: -32.5, way: 'west' }, { x: -78, z: -30.5, way: 'west' }, { x: 25, z: 32.5, way: 'east' },
  { x: 140, z: 30.3, way: 'east' }, { x: 165, z: 25.7, way: 'west' },
];
/** Where the gas seller pulls up; the first is in sight of downtown's start */
export const TRUCK_STOPS: Stop[] = [{ x: 7, z: -32.5, way: 'west' }, { x: -20, z: 32.5, way: 'east' }, { x: 190, z: 25.7, way: 'west' }];
/** Where people wave down a taxi */
export const HAILS: Stop[] = [
  { x: -14, z: -32.5, way: 'west' }, { x: -30, z: -32.5, way: 'west' }, { x: -70, z: -25.5, way: 'east' }, { x: 4, z: 32.5, way: 'east' }, { x: -32, z: 32.5, way: 'east' },
  { x: 84, z: 32.5, way: 'east' }, { x: 152, z: 30.3, way: 'east' }, { x: 148, z: 25.7, way: 'west' }, { x: 90, z: 25, way: 'west' },
];
/** Roads with room to go round somebody: from here to there */
export const WIDE: [Stop, Stop][] = [
  [{ x: 28, z: -32.5, way: 'west' }, { x: -50, z: -32.5, way: 'west' }],
  [{ x: -42, z: 32.5, way: 'east' }, { x: 95, z: 32.5, way: 'east' }],
];

/** Traffic lights: where each way stops, and the poles with the way they face */
export interface Crossing { stops: Stop[]; poles: { x: number; z: number; faces: number }[] }
const TO_WEST = -Math.PI / 2, TO_EAST = Math.PI / 2;
/** At the zebra crossings on both sides of downtown */
export const CROSSINGS: Crossing[] = [
  { stops: [{ x: 62.6, z: 32.5, way: 'east' }, { x: 71.4, z: 25, way: 'west' }], poles: [{ x: 63.2, z: 36.5, faces: TO_WEST }, { x: 70.8, z: 19.4, faces: TO_EAST }] },
  { stops: [{ x: -62.6, z: -31.5, way: 'west' }, { x: -71.4, z: -25.5, way: 'east' }], poles: [{ x: -63.2, z: -36.5, faces: TO_EAST }, { x: -70.8, z: -19.4, faces: TO_WEST }] },
];
