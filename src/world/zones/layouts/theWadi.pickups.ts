import type { PickupSpot } from '@/progression/Collectibles';

const spot = (n: number, id: string, x: number, y: number, z: number): PickupSpot => ({ key: `wadi-${String(n).padStart(2, '0')}`, id: `pickups/${id}`, x, y, z });

export const THE_WADI_PICKUPS: PickupSpot[] = [
  spot(1, 'CoffeeCup', -25, 2.3, 22),
  spot(2, 'Radio', 25, 1.7, -11),
  spot(3, 'HotDog', -14, 1.8, -4),
  spot(4, 'IceCream', -26, 1, 7),
  spot(5, 'Digital_Camera', -38, 2.4, -27),
  spot(6, 'Pizza', 36, 3.4, 20.5),
  spot(7, 'Hamburger', 38, 2.8, -26),
  spot(8, 'Console', 13, 1.2, 20),
  spot(9, 'WalkieTalkie', 2.3, 2.3, 16.4),
  spot(10, 'Sushi', 12, 2.8, 4),
];
