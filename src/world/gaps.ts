/** [x0, x1, z0, z1] in the zone's own coordinates */
type Area = [number, number, number, number];

export interface Gap {
  id: string;
  zone: string;
  name: string;
  points: number;
  /** Last touch of the ground or a rail */
  from: Area;
  /** Where the wheels must come down */
  to: Area;
  /** Counts the other way round too */
  both?: boolean;
}

/** Named jumps. Every one is ridden in tests/world/gaps.test.ts, so none is out of reach */
export const GAPS: Gap[] = [
  { id: 'street-dumpsters', zone: 'street', name: 'Trash Talk', points: 600, from: [-17.6, -12, 3, 7], to: [-33, -22.7, 1, 9] },
  { id: 'street-dock', zone: 'street', name: 'Special Delivery', points: 500, from: [-17, -13, -11.4, -7.2], to: [-18, -12, -32, -13.2] },
  { id: 'street-three', zone: 'street', name: 'Three Down', points: 200, from: [-12, -8, -4.6, 2.3], to: [-14, -6, -22, -5] },
  { id: 'street-five', zone: 'street', name: 'Five Down', points: 350, from: [-2.5, 2.5, -7, 1.3], to: [-5, 5, -26, -8] },
  { id: 'street-eight', zone: 'street', name: 'Eight Down', points: 600, from: [9, 15, -3.2, 2.2], to: [6, 18, -26, -5] },

  { id: 'park-funbox', zone: 'skate_park', name: 'Box Lunch', points: 400, from: [-2, 2, 0.5, 3], to: [-3, 3, -12, -2.7], both: true },
  { id: 'park-pyramid', zone: 'skate_park', name: 'Over the Pyramid', points: 500, from: [-12.5, -7.5, -6.5, -4.4], to: [-13, -7, -18, -11.4], both: true },
  { id: 'park-hills', zone: 'skate_park', name: 'Camel Hump', points: 450, from: [7.6, 12.4, 7.6, 12.4], to: [6, 14, -6, 4.8] },
  { id: 'park-launch', zone: 'skate_park', name: 'Express Delivery', points: 500, from: [6, 9.9, 13.2, 16.8], to: [14.5, 25, 10, 20] },
  { id: 'park-roof', zone: 'skate_park', name: 'Off the Roof', points: 400, from: [5, 10, -17, -12.8], to: [2, 13, -10.6, 6] },

  { id: 'amman-hubba', zone: 'old_amman', name: 'Over the Hubba', points: 700, from: [14.2, 17.4, -7.7, -3.5], to: [11, 20, -22, -11.1] },
  { id: 'amman-souk', zone: 'old_amman', name: 'Souk Runner', points: 500, from: [18, 22.6, 9.8, 14.2], to: [4, 13.5, 8, 16] },
  { id: 'amman-alley', zone: 'old_amman', name: 'Alley Cat', points: 350, from: [-1.2, 5.2, -7.7, -4.3], to: [-4, 8, -20, -11] },
  { id: 'amman-terrace', zone: 'old_amman', name: 'Terrace Hop', points: 350, from: [-1.2, 5.2, 6.3, 9.7], to: [-4, 8, 13, 24] },

  { id: 'wadi-seven', zone: 'wadi', name: 'Seven Hills', points: 500, from: [-4, 2, 17, 21.5], to: [-5, 3, 0, 14.8] },
  { id: 'wadi-bank', zone: 'wadi', name: 'Dry River', points: 550, from: [-19, -9, 17, 21.5], to: [-20, -8, 0, 12.8] },
  { id: 'wadi-funbox', zone: 'wadi', name: 'Over the Top', points: 450, from: [-20.5, -15.5, -8, -2], to: [-12, -1, -9, -1], both: true },
  { id: 'wadi-volcano', zone: 'wadi', name: 'Lava Flow', points: 600, from: [18, 24, -13.4, -8.6], to: [27, 34, -14, -8] },
  { id: 'wadi-rollers', zone: 'wadi', name: 'Speed Bumps', points: 400, from: [10.8, 15.2, 13.2, 17], to: [10.5, 15.5, 19, 30], both: true },

  { id: 'town-beetle', zone: 'connectors', name: 'Valet Parking', points: 700, from: [243.9, 246.8, 2.4, 6.9], to: [242, 249, -14, -1.4] },
  { id: 'town-kerb', zone: 'connectors', name: 'No Overnight Parking', points: 250, from: [234, 242, -13.95, -9.5], to: [232, 244, -26, -15.05], both: true },
  { id: 'town-water', zone: 'connectors', name: 'Walk on Water', points: 400, from: [228.2, 231.8, 118.8, 126], to: [228.2, 231.8, 100, 115.2], both: true },
];

const inside = ([x0, x1, z0, z1]: Area, x: number, z: number) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

/** Watches take-offs and clean landings for the gaps between them */
export class GapTracker {
  private start: { x: number; z: number } | null = null;

  constructor(private readonly gaps: Gap[], private readonly found: Set<string>) {}

  ofZone(zone: string): { gap: Gap; found: boolean }[] {
    return this.gaps.filter((g) => g.zone === zone).map((gap) => ({ gap, found: this.found.has(gap.id) }));
  }

  foundIn(zone: string): number { return this.ofZone(zone).filter((g) => g.found).length; }

  /** Coordinates inside the zone */
  leave(x: number, z: number): void { this.start = { x, z }; }

  /** Fell, or was moved */
  forget(): void { this.start = null; }

  /** Every gap this clean landing clears, and which of them for the first time */
  land(zone: string, x: number, z: number): { gap: Gap; first: boolean }[] {
    const s = this.start;
    this.start = null;
    if (!s) return [];
    return this.gaps
      .filter((g) => g.zone === zone && ((inside(g.from, s.x, s.z) && inside(g.to, x, z)) || (g.both && inside(g.to, s.x, s.z) && inside(g.from, x, z))))
      .map((gap) => {
        const first = !this.found.has(gap.id);
        this.found.add(gap.id);
        return { gap, first };
      });
  }
}
