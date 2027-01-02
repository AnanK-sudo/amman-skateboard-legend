import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { Flood } from './objects/FloodMast';
import type { ZoneLayout } from './zones/layouts/types';
import type { PeopleLayout } from './people/walk';
import type { Spot } from './people/Crowd';
import type { PickupSpot } from '@/progression/Collectibles';

export interface ZoneConfig {
  id: string;
  name: string;
  spawnPoint: THREE.Vector3;
}

export interface Zone {
  readonly config: ZoneConfig;
  /** The way the rider looks at the spawn point, radians; toward -Z without one */
  readonly facing?: number;
  /** Asset kits to preload before load() */
  readonly kits: string[];
  readonly layout?: ZoneLayout;
  readonly people?: PeopleLayout;
  /** Where a crowd stands to watch */
  readonly crowd?: readonly Spot[];
  readonly pickups?: PickupSpot[];
  /** Lamp heads of its own, besides the street lamps in the layout */
  readonly lamps?: readonly THREE.Vector3[];
  readonly floods?: readonly Flood[];
  load(scene: THREE.Scene, world: CANNON.World): void;
  unload(scene: THREE.Scene, world: CANNON.World): void;
}
