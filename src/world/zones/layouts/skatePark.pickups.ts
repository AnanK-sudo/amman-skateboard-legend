import type { PickupSpot } from '@/progression/Collectibles';

const spot = (n: number, id: string, x: number, y: number, z: number): PickupSpot => ({ key: `park-${String(n).padStart(2, '0')}`, id: `pickups/${id}`, x, y, z });

export const SKATE_PARK_PICKUPS: PickupSpot[] = [
  spot(1, 'CoffeeCup', -7, 2.1, -20),
  spot(2, 'Radio', 5, 2.1, -18),
  spot(3, 'HotDog', -10, 1.6, -8),
  spot(4, 'IceCream', 9.4, 1.2, 3),
  spot(5, 'Digital_Camera', -7.6, 1.1, 6.4),
  spot(6, 'Pizza', 18, 3.1, -3.4),
  spot(7, 'Hamburger', 18, 3.1, 6.8),
  spot(8, 'Console', 0, 0.6, -5.2),
  spot(9, 'WalkieTalkie', 0, 2.1, -22),
  spot(10, 'Sushi', 13, 2.4, 15),
];
