/** [x0, x1, z0, z1] in the zone's own coordinates */
type Area = [number, number, number, number];

/** A piece of the city worth owning: the best combo done on it is on the wall */
export interface SpotDef {
  id: string;
  zone: string;
  name: string;
  area: Area;
  /** Who has it before the player does: a rider from skins.ts, and what they scored */
  holder: string;
  score: number;
}

/** They never overlap, so a trick belongs to one spot at most. Each has its way in and its landing inside */
export const SPOTS: SpotDef[] = [
  { id: 'park-box', zone: 'skate_park', name: 'The Box', area: [-3.2, 3.2, -5.5, 4.6], holder: 'alien', score: 900 },
  { id: 'park-roof', zone: 'skate_park', name: 'The Roof', area: [-10.6, 10.6, -23.4, -9.6], holder: 'jiddo', score: 1800 },
  { id: 'park-wall', zone: 'skate_park', name: 'The Park Wall', area: [3, 16, 18.4, 23], holder: 'doctor', score: 2200 },
  { id: 'park-quarters', zone: 'skate_park', name: 'The Quarters', area: [12.5, 21.5, -9.2, 9.2], holder: 'punk', score: 3500 },
  { id: 'park-bowl', zone: 'skate_park', name: 'The Bowl', area: [-26.4, -10.8, -7.8, 7.8], holder: 'teta', score: 6000 },

  { id: 'street-ledge', zone: 'street', name: 'The Long Ledge', area: [-13.5, -2.6, 5.8, 10.2], holder: 'clown', score: 1500 },
  { id: 'street-five', zone: 'street', name: 'The Five', area: [-4.4, 5, -17, 1.4], holder: 'alien', score: 2000 },
  { id: 'street-dock', zone: 'street', name: 'The Dock', area: [-19.5, -11.5, -20, -6.4], holder: 'firefighter', score: 2500 },
  { id: 'street-dumpsters', zone: 'street', name: 'The Dumpsters', area: [-31, -13.8, 1.5, 8.6], holder: 'bear', score: 3000 },
  { id: 'street-eight', zone: 'street', name: 'The Eight', area: [7.5, 17.6, -18, 8.2], holder: 'killer', score: 4500 },
  { id: 'street-pipe', zone: 'street', name: 'The Half-pipe', area: [19, 31, -3, 19], holder: 'bigfoot', score: 8000 },

  { id: 'amman-pad', zone: 'old_amman', name: 'The Pad', area: [9, 19, 5.4, 10.6], holder: 'police', score: 2500 },
  { id: 'amman-rail', zone: 'old_amman', name: 'The Middle Rail', area: [3, 13.4, 0.4, 3.6], holder: 'doctor', score: 2800 },
  { id: 'amman-wall', zone: 'old_amman', name: 'The Cafe Wall', area: [-23, -1, -21.6, -19.2], holder: 'jiddo', score: 4000 },
  { id: 'amman-hubba', zone: 'old_amman', name: 'The Hubba', area: [5.5, 20.4, -16, -3.4], holder: 'sheriff', score: 5000 },
  { id: 'amman-theatre', zone: 'old_amman', name: 'The Theatre', area: [-24, -7.2, -10.6, 10.6], holder: 'teta', score: 10000 },

  { id: 'wadi-rollers', zone: 'wadi', name: 'The Rollers', area: [10.6, 15.4, 12.8, 27.4], holder: 'alien', score: 1200 },
  { id: 'wadi-seven', zone: 'wadi', name: 'The Seven', area: [-4.2, 3.2, 8, 20.6], holder: 'clown', score: 3000 },
  { id: 'wadi-table', zone: 'wadi', name: 'The Table', area: [-21, -7, -11, 1], holder: 'punk', score: 3500 },
  { id: 'wadi-pocket', zone: 'wadi', name: 'The Pocket', area: [-39, -22, -28, -11.2], holder: 'bear', score: 5000 },
  { id: 'wadi-vert', zone: 'wadi', name: 'The Vert', area: [19, 37, 15, 26], holder: 'bigfoot', score: 9000 },
  { id: 'wadi-bowl', zone: 'wadi', name: 'The Deep End', area: [10, 40, -28, 6], holder: 'teta', score: 12000 },

  { id: 'town-circle', zone: 'connectors', name: 'The Ninth Circle', area: [233.4, 242.6, 23.4, 32.6], holder: 'jiddo', score: 1500 },
  { id: 'town-kerbs', zone: 'connectors', name: 'The Kerbs', area: [212, 252.4, -15.4, -13.6], holder: 'police', score: 2000 },
  { id: 'town-touchline', zone: 'connectors', name: 'The Touchline', area: [216, 244, 60.2, 62.6], holder: 'bear', score: 2500 },
  { id: 'town-aisle', zone: 'connectors', name: 'The Late Shift', area: [216, 246, -25, -21], holder: 'clown', score: 4000 },
];

export function spotAt(zone: string, x: number, z: number, spots: SpotDef[] = SPOTS): SpotDef | null {
  return spots.find(({ zone: id, area: [x0, x1, z0, z1] }) => id === zone && x >= x0 && x <= x1 && z >= z0 && z <= z1) ?? null;
}
