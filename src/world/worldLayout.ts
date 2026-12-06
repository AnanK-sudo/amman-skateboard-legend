import type * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { OpenWorld } from './OpenWorld';
import { SkatePark } from './zones/SkatePark';
import { StreetSpot } from './zones/StreetSpot';
import { OldAmman } from './zones/OldAmman';
import { Connectors } from './zones/Connectors';

// Downtown (Street Spot) at the origin, Old Amman up the hill to the west through its east gate,
// the Skate Park to the east along downtown's south road. The connector boulevards line up with both.
/** Edge of the ground plate under the whole world (Connectors), less a margin */
export const WORLD_LIMITS = { x0: -275, x1: 265, z0: -165, z1: 145 };

export function buildOpenWorld(scene: THREE.Scene, world: CANNON.World): OpenWorld {
  const ow = new OpenWorld(scene, world);
  ow.add(new SkatePark(), [150, 0, -7.5], { x0: 80, x1: 225, z0: -85, z1: 70 });
  ow.add(new StreetSpot(), [0, 0, 0], { x0: -70, x1: 70, z0: -60, z1: 60 });
  ow.add(new OldAmman(), [-160, 0, -26], { x0: -235, x1: -90, z0: -100, z1: 48 });
  ow.add(new Connectors(), [0, 0, 0], null);
  return ow;
}
