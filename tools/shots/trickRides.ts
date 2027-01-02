/** Rides for tricks.ts: where it starts, how fast, and the keys (+ down, - up) at each sixtieth of a second */
export interface Ride { name: string; at: [x: number, y: number, z: number, yaw: number]; speed: number; frames: number; /** Watched from this frame on */ from: number; keys: Record<number, string>; /** The same, counted from leaving the ground */ air?: Record<number, string>; /** Walls put up for it, corner to corner on the ground */ walls?: [x0: number, z0: number, x1: number, z1: number][] }

const EAST = Math.PI / 2;
const ROAD: Ride['at'] = [60, 0, 28, EAST];
/** Straight up the quarter pipe of the Skate Park */
const RAMP: Ride['at'] = [153, 0, -2, EAST];
/** Towards a wall on the far side of the road, at an angle it can be ridden from */
const AT_WALL: Ride['at'] = [60, 0, 28, EAST - 0.35];
const WALL: [number, number, number, number] = [62, 30.4, 92, 30.8], OTHER: [number, number, number, number] = [69, 26.6, 92, 27];
export const RIDES: Ride[] = [
  { name: 'kickflip', at: ROAD, speed: 8, frames: 90, from: 20, keys: { 10: '+KeyJ', 28: '-KeyJ' } },
  { name: 'flipflip', at: ROAD, speed: 8, frames: 110, from: 20, keys: { 5: '+Space', 30: '-Space', 32: '+KeyJ', 34: '-KeyJ', 38: '+KeyS +KeyJ', 41: '-KeyS -KeyJ' } },
  { name: 'flipgrab', at: ROAD, speed: 8, frames: 110, from: 20, keys: { 5: '+Space', 30: '-Space', 32: '+KeyJ', 34: '-KeyJ', 40: '+KeyL', 62: '-KeyL' } },
  { name: 'grabflip', at: ROAD, speed: 8, frames: 110, from: 20, keys: { 5: '+Space', 30: '-Space', 32: '+KeyL', 44: '+KeyJ', 46: '-KeyJ', 48: '-KeyL' } },
  { name: 'revert', at: ROAD, speed: 8, frames: 70, from: 5, keys: { 10: '+KeyE', 13: '-KeyE', 40: '+KeyS +ShiftLeft', 43: '-ShiftLeft -KeyS' } },
  { name: 'wallflip', at: AT_WALL, speed: 8, frames: 120, from: 20, walls: [WALL], keys: { 2: '+Space', 20: '-Space', 22: '+KeyF', 52: '+KeyJ', 55: '-KeyJ -KeyF' } },
  { name: 'wallkick', at: AT_WALL, speed: 8, frames: 120, from: 20, walls: [WALL], keys: { 2: '+Space', 20: '-Space', 22: '+KeyF', 52: '+KeyK', 55: '-KeyK -KeyF' } },
  { name: 'walls', at: AT_WALL, speed: 8, frames: 150, from: 20, walls: [WALL, OTHER], keys: { 2: '+Space', 20: '-Space', 22: '+KeyF', 52: '+Space', 55: '-Space', 95: '+KeyJ', 98: '-KeyJ -KeyF' } },
  // The game's own walls: two alleys of Old Amman, a side wall and the shop fronts downtown
  { name: 'alley', at: [-207, 0, -54, Math.PI - 0.35], speed: 8, frames: 130, from: 15, keys: { 2: '+Space', 20: '-Space', 22: '+KeyF', 48: '+Space', 51: '-Space', 85: '+KeyJ', 88: '-KeyJ -KeyF' } },
  { name: 'alleyflip', at: [-109, 0, -64, -0.35], speed: 8, frames: 120, from: 15, keys: { 2: '+Space', 20: '-Space', 22: '+KeyF', 52: '+KeyJ', 55: '-KeyJ -KeyF' } },
  { name: 'downkick', at: [-15, 0, -43, Math.PI - 0.35], speed: 8, frames: 120, from: 15, keys: { 2: '+Space', 20: '-Space', 22: '+KeyF', 52: '+KeyK', 55: '-KeyK -KeyF' } },
  { name: 'shopflip', at: [48, 0.25, -39, -EAST - 0.35], speed: 8, frames: 120, from: 15, keys: { 2: '+Space', 20: '-Space', 22: '+KeyF', 52: '+KeyJ', 55: '-KeyJ -KeyF' } },
  { name: 'laser', at: ROAD, speed: 8, frames: 100, from: 20, keys: { 9: '+KeyS +KeyD', 10: '+KeyJ', 28: '-KeyJ', 30: '-KeyS -KeyD' } },
  { name: 'manual', at: ROAD, speed: 8, frames: 170, from: 10, keys: { 10: '+ShiftLeft', 14: '-ShiftLeft', 50: '+KeyL', 54: '-KeyL', 95: '+KeyJ', 110: '-KeyJ' } },
  { name: 'grind', at: [164, 0, -4.2, -EAST], speed: 9, frames: 130, from: 5, keys: { 2: '+Space', 18: '-Space', 20: '+KeyF', 46: '+KeyD +KeyS +KeyL', 50: '-KeyL -KeyD -KeyS', 64: '+KeyA +KeyL', 68: '-KeyL -KeyA', 84: '-KeyF' } },
  { name: 'pipe', at: RAMP, speed: 12, frames: 200, from: 80, keys: { 0: '+KeyW', 60: '+Space' }, air: { 1: '-Space', 2: '-KeyW', 8: '+KeyJ', 11: '-KeyJ', 26: '+KeyS +KeyJ', 29: '-KeyJ -KeyS' } },
  { name: 'backflip', at: RAMP, speed: 12, frames: 230, from: 80, keys: { 0: '+KeyW', 60: '+Space' }, air: { 1: '-Space', 2: '-KeyW', 6: '+KeyK', 9: '-KeyK' } },
  { name: 'frontflip', at: RAMP, speed: 12, frames: 230, from: 80, keys: { 0: '+KeyW', 60: '+Space' }, air: { 1: '-Space', 2: '-KeyW +KeyS', 6: '+KeyK', 9: '-KeyK -KeyS' } },
  { name: 'barrel', at: RAMP, speed: 12, frames: 230, from: 80, keys: { 0: '+KeyW', 60: '+Space' }, air: { 1: '-Space', 2: '-KeyW +KeyS +KeyA', 6: '+KeyK', 9: '-KeyK -KeyS -KeyA' } },
  { name: 'combo', at: ROAD, speed: 8, frames: 260, from: 20, keys: { 10: '+KeyJ', 28: '-KeyJ', 62: '+ShiftLeft', 66: '-ShiftLeft', 95: '+KeyL', 99: '-KeyL', 130: '+Space', 150: '-Space', 152: '+KeyJ', 154: '-KeyJ', 160: '+KeyD +KeyJ', 163: '-KeyJ -KeyD' } },
  // Feet off the board. The low rail and the ledge are downtown's
  { name: 'hippie', at: [0, 0, 19.2, Math.PI], speed: 8, frames: 70, from: 5, keys: { 8: '+KeyA +KeyL', 11: '-KeyL -KeyA' } },
  { name: 'wallie', at: [-8, 0, 13, Math.PI], speed: 8, frames: 70, from: 8, keys: { 12: '+KeyL', 15: '-KeyL' } },
  { name: 'fastplant', at: ROAD, speed: 8, frames: 70, from: 5, keys: { 8: '+KeyD +KeyL', 11: '-KeyL -KeyD' } },
  { name: 'north', at: ROAD, speed: 8, frames: 90, from: 20, keys: { 2: '+Space', 25: '-Space', 27: '+KeyS +KeyK', 30: '-KeyK -KeyS' } },
  { name: 'south', at: ROAD, speed: 8, frames: 90, from: 20, keys: { 2: '+Space', 25: '-Space', 27: '+KeyD +KeyK', 30: '-KeyK -KeyD' } },
  { name: 'footcombo', at: [0, 0, 26, Math.PI], speed: 8, frames: 200, from: 5, keys: { 8: '+KeyL', 11: '-KeyL', 62: '+KeyA +KeyL', 65: '-KeyL -KeyA', 90: '+KeyS +KeyJ', 93: '-KeyJ -KeyS', 150: '+ShiftLeft', 153: '-ShiftLeft' } },
  { name: 'wallplant', at: [60, 0, 28, EAST], speed: 8, frames: 150, from: 20, walls: [[71, 24, 71.5, 32]], keys: { 50: '+KeyL', 53: '-KeyL' } },
  { name: 'onefoot', at: ROAD, speed: 8, frames: 150, from: 10, keys: { 8: '+ShiftLeft', 12: '-ShiftLeft', 40: '+KeyK', 43: '-KeyK', 70: '+KeyL', 73: '-KeyL', 82: '+KeyK', 85: '-KeyK' } },
  { name: 'andrecht', at: RAMP, speed: 12, frames: 200, from: 78, keys: { 0: '+KeyW', 72: '+KeyA +KeyK', 75: '-KeyK -KeyA -KeyW' } },
  { name: 'eggplant', at: RAMP, speed: 12, frames: 200, from: 78, keys: { 0: '+KeyW', 71: '-KeyW +KeyS', 72: '+KeyK', 75: '-KeyK -KeyS' } },
];
