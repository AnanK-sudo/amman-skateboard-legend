import type { PickupSpot } from '@/progression/Collectibles';

const spots: Array<[string, number, number, number]> = [
  ['pickups/CoffeeCup', -10, -1.75, 0],
  ['pickups/Milk', 12, 1.2, -8],
  ['pickups/Canned_Food', 14.5, 1.7, -4.5],
  ['pickups/Canned_Tuna', 11.5, 1.15, 2],
  ['pickups/FrozenPizza', -13, 1.43, -20.5],
  ['pickups/HotDog', 14, 0.9, 9],
  ['pickups/Microphone', 20, 1.8, 8.5],
  ['pickups/Router', 26, 6.7, -32],
  ['pickups/USB_Stick', 0, 2.6, -24],
  ['pickups/SecurityCamera', 27.5, 1.43, -13],
];

export const OLD_AMMAN_PICKUPS: PickupSpot[] = spots.map(([id, x, y, z], i) => ({
  key: `amman-${String(i + 1).padStart(2, '0')}`, id, x, y, z,
}));
