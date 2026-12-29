import type * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { OpenWorld } from './OpenWorld';
import { SkatePark } from './zones/SkatePark';
import { StreetSpot } from './zones/StreetSpot';
import { OldAmman } from './zones/OldAmman';
import { TheWadi } from './zones/TheWadi';
import { Citadel } from './zones/Citadel';
import { Connectors } from './zones/Connectors';
import { WORLD_LIMITS } from './zones/layouts/connectors';

// Downtown (Street Spot) at the origin, Old Amman up the hill to the west through its east gate,
// the Skate Park to the east along downtown's south road. The connector boulevards line up with both.
// The Wadi, a whole skatepark, is south of the Skate Park, down the street between its houses.
export { WORLD_LIMITS };

export function buildOpenWorld(scene: THREE.Scene, world: CANNON.World): OpenWorld {
  const ow = new OpenWorld(scene, world);
  ow.add(new SkatePark(), [150, 0, -7.5], { x0: 80, x1: 225, z0: -85, z1: 70 }, { x0: 80, x1: 204, z0: -85, z1: 70 });
  ow.add(new StreetSpot(), [0, 0, 0], { x0: -70, x1: 70, z0: -60, z1: 60 });
  ow.add(new OldAmman(), [-160, 0, -26], { x0: -235, x1: -90, z0: -100, z1: 48 });
  ow.add(new TheWadi(), [121, 0, 112], { x0: 50, x1: 195, z0: 70, z1: 178 });
  // Along the north edge, behind Old Amman and downtown: from the top of the hill in the west to the wall it ends at
  ow.add(new Citadel(), [0, 0, -137], { x0: -275, x1: 110, z0: -165, z1: -102 });
  // The streets belong to nobody, but the end of the road in the east has the car park and the pitch
  ow.add(new Connectors(), [0, 0, 0], null, { x0: 204, x1: 270, z0: -70, z1: 157 });
  return ow;
}
