import type * as THREE from 'three';
import type { Placement, Rect } from '@/world/assets/place';

export interface ShotCamera { pos: THREE.Vector3Tuple; target: THREE.Vector3Tuple }

export interface ZoneLayout {
  placements: Placement[];
  /** Every existing skate object and the spawn area; collider placements must stay out */
  keepClear: Rect[];
  cameras: [ShotCamera, ShotCamera, ShotCamera, ShotCamera];
}
