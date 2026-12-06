import type * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { library, type AssetLibrary } from './AssetLibrary';

export class ZoneContext {
  private readonly objects: THREE.Object3D[] = [];
  private readonly bodies: CANNON.Body[] = [];

  constructor(
    readonly scene: THREE.Scene,
    readonly world: CANNON.World,
    readonly lib: Pick<AssetLibrary, 'instance'> & Partial<Pick<AssetLibrary, 'colliderOf'>> = library,
  ) {}

  add(obj: THREE.Object3D): void {
    this.scene.add(obj);
    this.objects.push(obj);
  }

  addBody(body: CANNON.Body): void {
    this.world.addBody(body);
    this.bodies.push(body);
  }

  dispose(): void {
    for (const o of this.objects) this.scene.remove(o);
    for (const b of this.bodies) this.world.removeBody(b);
    this.objects.length = 0;
    this.bodies.length = 0;
  }
}
