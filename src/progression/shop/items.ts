import { DECKS } from '@/world/decks';

/** Where on the rider a thing goes. One at a time in each place */
export const PLACES = ['head', 'face', 'neck', 'back', 'trail'] as const;
export type Place = (typeof PLACES)[number];
export type Worn = Partial<Record<Place, string>>;

export interface Gear { id: string; place: Place; name: string; /** Dinars */ price: number; /** Colour of a trail */ color?: number }

/** Looks only. Nothing here changes how anybody skates, so scores stay comparable */
export const GEAR: Gear[] = [
  { id: 'beanie', place: 'head', name: 'Beanie', price: 15 },
  { id: 'cap', place: 'head', name: 'Cap', price: 20 },
  { id: 'tarboosh', place: 'head', name: 'Tarboosh', price: 45 },
  { id: 'headphones', place: 'head', name: 'Headphones', price: 60 },
  { id: 'crown', place: 'head', name: 'Crown', price: 500 },
  { id: 'shades', place: 'face', name: 'Sunglasses', price: 25 },
  { id: 'shemagh', place: 'neck', name: 'Shemagh', price: 40 },
  { id: 'chain', place: 'neck', name: 'Gold chain', price: 120 },
  { id: 'backpack', place: 'back', name: 'Backpack', price: 30 },
  { id: 'flag', place: 'back', name: 'Flag cape', price: 90 },
  { id: 'oud', place: 'back', name: 'Oud', price: 150 },
  { id: 'trail_mint', place: 'trail', name: 'Mint trail', price: 35, color: 0x2fffb0 },
  { id: 'trail_rose', place: 'trail', name: 'Rose trail', price: 35, color: 0xff4f86 },
  { id: 'trail_blue', place: 'trail', name: 'Blue trail', price: 35, color: 0x4aa3ff },
];

export const gearById = (id: string | undefined): Gear | null => GEAR.find((g) => g.id === id) ?? null;

/** Dinars for anything on sale, or null when it is not */
export function priceOf(id: string): number | null {
  const deck = DECKS.find((d) => d.id === id);
  if (deck) return deck.unlock.kind === 'price' ? deck.unlock.jd : null;
  return gearById(id)?.price ?? null;
}
