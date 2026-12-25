import type * as THREE from 'three';
import { CATALOG, type CatalogEntry } from './catalog.gen';

export type Collider = 'none' | 'box';
export type Segment = [THREE.Vector3Tuple, THREE.Vector3Tuple];

export interface Kind {
  collider: Collider;
  /** Collider size when it should differ from the visual bounds: trunks, bench seats */
  box?: THREE.Vector3Tuple;
  /** Footprint for keep-clear checks when the real collider comes from geometry at runtime */
  footprint?: THREE.Vector3Tuple;
  /** Grind lines in the asset's local space, origin at its bottom center */
  grind?: Segment[];
}

const INSET = 0.05;
const NONE: Kind = { collider: 'none' };
const TINY = 0.35;

const alongX = (e: CatalogEntry, y = e.size[1], z = 0): Segment => [[-e.size[0] / 2 + INSET, y, z], [e.size[0] / 2 - INSET, y, z]];
const alongZ = (e: CatalogEntry, y = e.size[1], x = 0): Segment => [[x, y, -e.size[2] / 2 + INSET], [x, y, e.size[2] / 2 - INSET]];

const RULES: Array<[RegExp, (e: CatalogEntry) => Kind]> = [
  [/^(pickups|people|plants)\//, () => NONE],
  // Which long edge faces the road depends on each placement, and the far edge sits inside shopfront colliders
  [/^urban-roads\/road_side/, () => ({ collider: 'box' })],
  // The arm hangs over the road; a bounding-box collider would be an invisible wall
  [/^urban-street\/traffic_light/, () => NONE],
  [/^urban-roads\//, () => NONE],
  [/^urban-street\/(trash|metaltrashcan_lid|pipe_endpie)/i, () => NONE],
  [/^hedges\/.*root/i, () => NONE],
  [/^trees\/Grass/, () => NONE],
  [/^trees\/(Tree|Trunk)/, () => ({ collider: 'box', footprint: [0.6, 4, 0.6] })],
  [/^cityprops\/StreetBench$/, (e) => ({ collider: 'box', box: [e.size[0], 0.45, e.size[2]], grind: [alongZ(e, 0.45)] })],
  [/^urban-street\/busstop_bench/, (e) => ({ collider: 'box', grind: [alongZ(e)] })],
  [/^cityprops\/(ConcreteRoadblock|Roadblock02)$/, (e) => ({ collider: 'box', grind: [alongX(e)] })],
  [/^urban-street\/Jersey_barrier/, (e) => ({ collider: 'box', grind: [alongX(e)] })],
  // Taller than it looks: the riders with the most pop would clear the bar of the park fence from the flat
  [/^urban-walls\/metalfence/, (e) => ({ collider: 'box', box: [e.size[0], 1.95, e.size[2]] })],
  [/^urban-walls\/(drystone_wall(_half)?_capped|plaster_wall(_half)?)$/, (e) => ({ collider: 'box', grind: [alongX(e)] })],
];

export function kindOf(id: string): Kind {
  const e = CATALOG[id];
  if (!e) return NONE;
  for (const [re, rule] of RULES) if (re.test(id)) return rule(e);
  return Math.max(...e.size) < TINY ? NONE : { collider: 'box' };
}
