import * as THREE from 'three';
import { library, type AssetLibrary } from '@/world/assets/AssetLibrary';

export interface PickupSpot { key: string; id: string; x: number; y: number; z: number }

const REACH = 1.2;
const SPIN = 1.5;
const BOB = 0.1;
const BOB_HZ = 1.2;
const TARGET_SIZE = 0.45;

interface Live { spot: PickupSpot; obj: THREE.Object3D }

export function displayName(id: string): string {
  return id.split('/').pop()!
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
}

export class Collectibles {
  private readonly lib: Pick<AssetLibrary, 'instance'>;
  private readonly collected: Set<string>;
  private readonly size: number | null;
  private live: Live[] = [];
  private spots: PickupSpot[] = [];
  private scene: THREE.Scene | null = null;
  private time = 0;

  /** size: what the longest side of every one is scaled to; null leaves them as they come */
  constructor(lib: Pick<AssetLibrary, 'instance'> = library, collected: Set<string> = new Set(), size: number | null = TARGET_SIZE) {
    this.lib = lib;
    this.size = size;
    this.collected = collected;
  }

  spawn(scene: THREE.Scene, spots: PickupSpot[]): void {
    this.clear();
    this.scene = scene;
    this.spots = spots;
    for (const spot of spots) {
      if (this.collected.has(spot.key)) continue;
      const inst = this.lib.instance(spot.id);
      if (!inst) continue;
      if (this.size !== null) {
        const size = new THREE.Box3().setFromObject(inst).getSize(new THREE.Vector3());
        inst.scale.setScalar(this.size / Math.max(size.x, size.y, size.z, 0.01));
      }
      const obj = new THREE.Group();
      obj.add(inst);
      obj.position.set(spot.x, spot.y, spot.z);
      scene.add(obj);
      this.live.push({ spot, obj });
    }
  }

  /** Returns the key of the pickup collected this frame, if any */
  update(dt: number, skater: THREE.Vector3): string | null {
    this.time += dt;
    let got: string | null = null;
    for (const l of this.live) {
      l.obj.rotation.y += SPIN * dt;
      l.obj.position.y = l.spot.y + Math.sin(this.time * BOB_HZ * Math.PI * 2) * BOB;
      if (!got && Math.hypot(l.spot.x - skater.x, l.spot.y - skater.y, l.spot.z - skater.z) < REACH) got = l.spot.key;
    }
    if (got) {
      const hit = this.live.find((l) => l.spot.key === got)!;
      this.scene?.remove(hit.obj);
      this.live = this.live.filter((l) => l !== hit);
      this.collected.add(got);
    }
    return got;
  }

  counts(): { found: number; total: number } {
    return { found: this.spots.filter((s) => this.collected.has(s.key)).length, total: this.spots.length };
  }

  nameOf(key: string): string {
    const spot = this.spots.find((s) => s.key === key);
    return spot ? displayName(spot.id) : key;
  }

  clear(): void {
    if (this.scene) for (const l of this.live) this.scene.remove(l.obj);
    this.live = [];
    this.spots = [];
  }
}
