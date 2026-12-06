import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Zone } from './ZoneBase';
import { library, type AssetLibrary } from './assets/AssetLibrary';

export function zoneKits(zone: Zone): string[] {
  const people = import.meta.env.VITE_PEOPLE === 'off' ? [] : [...(zone.people?.walkers ?? []), ...(zone.people?.idlers ?? [])].map((p) => `people/${p.character}`);
  const pickups = zone.pickups?.length ? ['pickups'] : [];
  return [...new Set([...zone.kits, ...people, ...pickups])];
}

export class ZoneManager {
  private zones = new Map<string, Zone>();
  private _activeZoneId: string | null = null;
  private scene: THREE.Scene;
  private world: CANNON.World;
  private lib: Pick<AssetLibrary, 'preload'>;
  private queue: Promise<void> = Promise.resolve();

  constructor(scene: THREE.Scene, world: CANNON.World, lib: Pick<AssetLibrary, 'preload'> = library) {
    this.scene = scene;
    this.world = world;
    this.lib = lib;
  }

  get activeZoneId(): string | null { return this._activeZoneId; }

  register(zone: Zone): void { this.zones.set(zone.config.id, zone); }

  getZone(id: string): Zone | null { return this.zones.get(id) ?? null; }

  // Switches run one at a time, so a second Tab during a transition waits instead of loading over the first
  switchTo(id: string, onProgress?: (done: number, total: number) => void): Promise<void> {
    const run = async () => {
      const zone = this.zones.get(id);
      if (!zone) throw new Error(`Zone "${id}" not registered`);
      await this.lib.preload(zoneKits(zone), onProgress);
      if (this._activeZoneId) this.zones.get(this._activeZoneId)!.unload(this.scene, this.world);
      zone.load(this.scene, this.world);
      this._activeZoneId = id;
    };
    const next = this.queue.then(run);
    this.queue = next.catch(() => {});
    return next;
  }
}
