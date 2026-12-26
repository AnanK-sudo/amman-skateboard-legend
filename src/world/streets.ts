export interface Place { x: number; z: number }

/** Crossings and bends of the town, in the world. A rider goes straight from one to the next */
const NODES: Record<string, Place> = {
  theatre: { x: -160, z: -26 }, gate: { x: -134, z: -26 }, circleWest: { x: -108, z: -28 }, west: { x: -72, z: -28 },
  plazaNW: { x: -49.2, z: -28 }, plazaN: { x: 0, z: -27 }, plazaNE: { x: 38, z: -28 }, plazaW: { x: -49.2, z: 10 }, plazaMid: { x: -3, z: 11 }, plazaE: { x: 38, z: 12 },
  plazaSW: { x: -49.2, z: 28 }, plazaS: { x: 0, z: 28 }, plazaSE: { x: 38, z: 28 }, east: { x: 72, z: 28 }, houses: { x: 121, z: 28 },
  wadiGate: { x: 121, z: 74 }, wadi: { x: 121, z: 96 }, parkRoad: { x: 150, z: 28 }, parkGate: { x: 150, z: 15 }, parkIn: { x: 145.4, z: 12.4 }, parkSide: { x: 145.4, z: 8.4 }, circleEast: { x: 222, z: 28 }, circleN: { x: 227.3, z: 15 }, circleS: { x: 229, z: 41 },
  carPark: { x: 227.3, z: -6 }, pitch: { x: 230, z: 52 },
};
const ROADS: [string, string][] = [
  ['theatre', 'gate'], ['gate', 'circleWest'], ['circleWest', 'west'], ['west', 'plazaNW'], ['plazaNW', 'plazaN'], ['plazaN', 'plazaNE'],
  ['plazaNW', 'plazaW'], ['plazaW', 'plazaSW'], ['plazaW', 'plazaMid'], ['plazaMid', 'plazaE'], ['plazaNE', 'plazaE'], ['plazaE', 'plazaSE'], ['plazaMid', 'plazaS'],
  ['plazaSW', 'plazaS'], ['plazaS', 'plazaSE'], ['plazaSE', 'east'], ['east', 'houses'], ['houses', 'wadiGate'], ['wadiGate', 'wadi'], ['houses', 'parkRoad'], ['parkRoad', 'parkGate'], ['parkGate', 'parkIn'], ['parkIn', 'parkSide'],
  ['parkRoad', 'circleEast'], ['circleEast', 'circleN'], ['circleEast', 'circleS'], ['circleN', 'carPark'], ['circleS', 'pitch'],
];

/** Every road as its two ends */
export const roads = (): [Place, Place][] => ROADS.map(([a, b]) => [NODES[a], NODES[b]]);

const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);

/** The nearest road, how far off it is, and where on it */
function onto(p: Place): { road: [string, string]; at: Place; off: number } {
  let best = { road: ROADS[0], at: p, off: Infinity };
  for (const road of ROADS) {
    const a = NODES[road[0]], b = NODES[road[1]], dx = b.x - a.x, dz = b.z - a.z;
    const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))), at = { x: a.x + u * dx, z: a.z + u * dz }, off = far(p, at);
    if (off < best.off) best = { road, at, off };
  }
  return best;
}

export interface Route { points: Place[]; length: number }

/** The way through the streets, both ends included */
export function route(from: Place, to: Place): Route {
  const a = onto(from), b = onto(to), done = new Map<string, { cost: number; by: string | null }>();
  const straight = far(from, to), same = a.road === b.road;
  if (same || straight < 14) return { points: [from, to], length: straight };
  const open = new Map(a.road.map((n) => [n, { cost: a.off + far(a.at, NODES[n]), by: null as string | null }]));
  while (open.size) {
    const [name, here] = [...open].reduce((l, r) => (r[1].cost < l[1].cost ? r : l));
    open.delete(name);
    done.set(name, here);
    for (const road of ROADS) {
      if (!road.includes(name)) continue;
      const next = road[0] === name ? road[1] : road[0], cost = here.cost + far(NODES[name], NODES[next]);
      if (!done.has(next) && cost < (open.get(next)?.cost ?? Infinity)) open.set(next, { cost, by: name });
    }
  }
  const last = b.road.reduce((l, r) => (done.get(r)!.cost + far(NODES[r], b.at) < done.get(l)!.cost + far(NODES[l], b.at) ? r : l));
  const names: string[] = [];
  for (let n: string | null = last; n; n = done.get(n)!.by) names.unshift(n);
  const between = [a.at, ...names.map((n) => NODES[n]), b.at].filter((p, i, all) => far(p, from) > 0.5 && far(p, to) > 0.5 && (i === 0 || far(p, all[i - 1]) > 0.5));
  const points = [from, ...between, to];
  return { points, length: points.reduce((sum, p, i) => sum + (i ? far(p, points[i - 1]) : 0), 0) };
}

/** Where to look next: the first point of the way that is not reached yet */
export function ahead(points: Place[], reached = 7): Place {
  const [here, ...rest] = points;
  return rest.find((p) => far(here, p) > reached) ?? points[points.length - 1];
}
