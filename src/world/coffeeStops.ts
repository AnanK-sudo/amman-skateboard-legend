import type { Place } from './streets';

export interface CoffeeStop extends Place { id: string; /** Said as "to ..." */ name: string }

/** Doors and corners that order coffee, in the world. Each is flat, and clear all round: tests/world/coffeeStops.test.ts */
export const COFFEE_STOPS: CoffeeStop[] = [
  { id: 'theatre', name: 'The Theatre', x: -162, z: -26 },
  { id: 'souk', name: 'The Souk', x: -136.6, z: -30.8 },
  { id: 'gate', name: 'The Old Gate', x: -128, z: -28 },
  { id: 'west', name: 'West Street', x: -82, z: -22.9 },
  { id: 'corner', name: 'The West Corner', x: -44, z: 4 },
  { id: 'plaza', name: 'The Plaza', x: 0, z: 19 },
  { id: 'steps', name: 'The Steps', x: 2, z: -21 },
  { id: 'homes', name: 'The Houses', x: 108, z: 22 },
  { id: 'park', name: 'The Skate Park', x: 148.5, z: 7.4 },
  { id: 'wadi', name: 'The Wadi Gate', x: 124, z: 76 },
  { id: 'bowl', name: 'The Wadi', x: 112, z: 98 },
  { id: 'road', name: 'East Street', x: 196, z: 35 },
  { id: 'cars', name: 'The Car Park', x: 230, z: -6 },
  { id: 'pitch', name: 'The Pitch', x: 230, z: 50 },
];

export interface Cart extends Place { /** Which way its counter faces */ yaw: number; /** Where a rider stands to take an order */ stand: Place }
/** Coffee carts: the places where a shift starts */
export const CARTS: Cart[] = [
  { x: 44, z: 14, yaw: -Math.PI / 2, stand: { x: 41, z: 14 } },
  { x: 143, z: 38.5, yaw: Math.PI, stand: { x: 143, z: 35.4 } },
  { x: -137, z: -20, yaw: Math.PI, stand: { x: -137, z: -23.4 } },
  { x: 236, z: 47, yaw: Math.PI, stand: { x: 236, z: 43.6 } },
];
