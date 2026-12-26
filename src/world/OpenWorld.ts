import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { Zone } from './ZoneBase';
import { zoneKits } from './ZoneManager';
import { library, type AssetLibrary } from './assets/AssetLibrary';
import type { GrindPath } from '@/player/grindMerge';
import { MAST } from './objects/FloodMast';
import { bakeStatic } from './geometry/bakeStatic';
import { GroundShades, type Shade } from './objects/groundShade';

export interface Bounds { x0: number; x1: number; z0: number; z1: number }
/** Height of the glass on the street lamp model */
const LAMP_HEAD = 4.2;

export interface Region { zone: Zone; offset: THREE.Vector3; root: THREE.Scene; bounds: Bounds | null }

/**
 * Every zone loads at once, each under its own translated root, so zone code keeps its local coordinates.
 * Physics bodies a zone adds are shifted by its offset after load; grind paths are converted on read.
 */
export class OpenWorld {
  readonly regions: Region[] = [];
  private readonly scene: THREE.Scene;
  private readonly world: CANNON.World;
  private readonly lib: Pick<AssetLibrary, 'preload'>;

  constructor(scene: THREE.Scene, world: CANNON.World, lib: Pick<AssetLibrary, 'preload'> = library) {
    this.scene = scene;
    this.world = world;
    this.lib = lib;
  }

  add(zone: Zone, offset: THREE.Vector3Tuple, bounds: Bounds | null): Region {
    const root = new THREE.Scene();
    root.name = `zone:${zone.config.id}`;
    root.position.fromArray(offset);
    const region = { zone, offset: new THREE.Vector3(...offset), root, bounds };
    this.regions.push(region);
    return region;
  }

  async load(onProgress?: (done: number, total: number) => void): Promise<void> {
    const kits = [...new Set(this.regions.flatMap((r) => zoneKits(r.zone)))];
    await this.lib.preload(kits, onProgress);
    for (const r of this.regions) {
      this.scene.add(r.root);
      const before = new Set(this.world.bodies);
      r.zone.load(r.root, this.world);
      const shift = new CANNON.Vec3(r.offset.x, r.offset.y, r.offset.z);
      for (const b of this.world.bodies) {
        if (before.has(b)) continue;
        b.position.vadd(shift, b.position);
        b.aabbNeedsUpdate = true;
      }
      r.root.updateMatrixWorld(true);
    }
  }

  regionAt(x: number, z: number): Region | null {
    return this.regions.find((r) => r.bounds && x >= r.bounds.x0 && x <= r.bounds.x1 && z >= r.bounds.z0 && z <= r.bounds.z1) ?? null;
  }

  spawnOf(r: Region): THREE.Vector3 {
    return r.zone.config.spawnPoint.clone().add(r.offset);
  }

  /** The light of every street lamp, in the world */
  lampHeads(): THREE.Vector3[] {
    return this.regions.flatMap((r) => [
      ...(r.zone.layout?.placements ?? []).filter((p) => p.id === 'cityprops/StreetLight').map((p) => new THREE.Vector3(p.x, (p.y ?? 0) + LAMP_HEAD, p.z)),
      ...(r.zone.lamps ?? []).map((l) => l.clone()),
    ].map((at) => at.add(r.offset)));
  }

  /** The floodlit places of the parks, in the world: where the lamps hang, and the middle of the ground they light */
  floods(): { head: THREE.Vector3; ground: THREE.Vector3 }[] {
    return this.regions.flatMap((r) => (r.zone.floods ?? []).map(({ x, z, aim }) => ({
      // The light stands off its mast, so the mast does not burn out
      head: new THREE.Vector3(x + (aim[0] - x) * 0.35, MAST, z + (aim[1] - z) * 0.35).add(r.offset), ground: new THREE.Vector3(aim[0], 0, aim[1]).add(r.offset),
    })));
  }

  private paths: GrindPath[] | null = null;

  /** Merges each zone's scenery to cut draw calls. Once, after load and before people and pickups are added */
  bake(): void {
    this.paths = this.grindPaths();
    // Under the parked cars, while they still stand by themselves
    const under: { of: THREE.Object3D; shades: Shade[] }[] = [];
    for (const r of this.regions) r.root.traverse((of) => { if (of.userData.shades) under.push({ of, shades: of.userData.shades as Shade[] }); });
    if (under.length) this.scene.add(new GroundShades(under).mesh);
    for (const r of this.regions) bakeStatic(r.root);
  }

  grindPaths(): GrindPath[] {
    if (this.paths) return this.paths;
    const out: GrindPath[] = [];
    for (const r of this.regions) {
      r.root.traverse((o) => {
        const g = o.userData.grindPath as GrindPath | undefined;
        if (g) out.push({ start: g.start.clone().add(r.offset), end: g.end.clone().add(r.offset) });
      });
    }
    return out;
  }
}
