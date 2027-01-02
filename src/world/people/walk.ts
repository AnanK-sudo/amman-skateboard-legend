import type * as THREE from 'three';
import type { Area } from './stroll';

export interface Route { points: THREE.Vector3Tuple[]; speed: number }

export interface PeopleLayout {
  /** crossing: over the road and back, from kerb to kerb, only when those lights are red. roam: where they go as they please; the route is where they start, until the way is known */
  walkers: Array<{ character: string; route: Route; offset: number; crossing?: number; roam?: Area }>;
  idlers: Array<{ character: string; x: number; z: number; y?: number; rotY: number }>;
}

export const MAX_PEOPLE = 12;
const YIELD_NEAR = 1.6;
const YIELD_CLEAR = 2.5;

const segLen = (a: THREE.Vector3Tuple, b: THREE.Vector3Tuple) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

export function routeLength(route: Route): number {
  const p = route.points;
  return p.reduce((s, a, i) => s + segLen(a, p[(i + 1) % p.length]), 0);
}

/** Position along a closed loop, with yaw facing the next point (+Z forward, as the characters face) */
export function stepAlongRoute(route: Route, distance: number): { pos: THREE.Vector3Tuple; heading: number } {
  const p = route.points;
  const total = routeLength(route);
  let d = ((distance % total) + total) % total;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    const len = segLen(a, b);
    if (d <= len || i === p.length - 1) {
      const t = len > 0 ? Math.min(d / len, 1) : 0;
      return {
        pos: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
        heading: Math.atan2(b[0] - a[0], b[2] - a[2]),
      };
    }
    d -= len;
  }
  return { pos: [...p[0]], heading: 0 };
}

export function avoidState(prev: 'walk' | 'yield', distToSkater: number): 'walk' | 'yield' {
  if (prev === 'walk') return distToSkater < YIELD_NEAR ? 'yield' : 'walk';
  return distToSkater > YIELD_CLEAR ? 'walk' : 'yield';
}

/** Maps wanted character names to loaded people ids, filling gaps with unused ones */
export function pickCharacters(wanted: string[], available: string[]): Array<string | null> {
  const used = new Set<string>();
  const direct = wanted.map((w) => {
    const id = `people/${w}`;
    if (available.includes(id) && !used.has(id)) { used.add(id); return id; }
    return null;
  });
  const spare = available.filter((id) => !used.has(id));
  return direct.map((id, i) => id ?? spare.shift() ?? (available.includes(`people/${wanted[i]}`) ? `people/${wanted[i]}` : null));
}
