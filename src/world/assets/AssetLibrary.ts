import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { CATALOG, KITS } from './catalog.gen';
import { toonify } from '@/shaders/GraffitiMaterial';

export interface KitLoader { load(url: string): Promise<THREE.Object3D> }

const SMALL = 0.5;

function gltfKitLoader(): KitLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return { load: async (url) => (await loader.loadAsync(url)).scene };
}

function prepare(root: THREE.Object3D, kit: string): void {
  for (const node of root.children) {
    const entry = CATALOG[kit.startsWith('people/') ? kit : `${kit}/${node.name}`];
    const castShadow = !entry || Math.max(...entry.size) >= SMALL;
    node.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => toonify(m)) : toonify(mesh.material);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
    });
  }
}

export class AssetLibrary {
  private readonly loader: KitLoader;
  private readonly pending = new Map<string, Promise<void>>();
  private readonly roots = new Map<string, THREE.Object3D>();

  constructor(loader?: KitLoader) {
    this.loader = loader ?? gltfKitLoader();
  }

  preload(kits: string[], onProgress?: (done: number, total: number) => void): Promise<void> {
    let done = 0;
    const total = kits.length;
    return Promise.all(kits.map((k) => this.ensure(k).then(() => onProgress?.(++done, total)))).then(() => undefined);
  }

  has(id: string): boolean {
    return this.node(id) !== null;
  }

  instance(id: string): THREE.Object3D | null {
    const node = this.node(id);
    if (!node) return null;
    let skinned = false;
    node.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = true; });
    return skinned ? cloneSkinned(node) : node.clone(true);
  }

  peopleIds(): string[] {
    return [...this.roots.keys()].filter((k) => k.startsWith('people/'));
  }

  private node(id: string): THREE.Object3D | null {
    const entry = CATALOG[id];
    const root = entry && this.roots.get(entry.kit);
    return root?.children.find((c) => c.name === entry.node) ?? null;
  }

  private ensure(kit: string): Promise<void> {
    let p = this.pending.get(kit);
    if (!p) {
      const url = import.meta.env.BASE_URL + (KITS[kit]?.url ?? `assets/kits/${kit}.glb`);
      p = this.loader.load(url).then(
        (root) => { prepare(root, kit); this.roots.set(kit, root); },
        (err) => { this.pending.delete(kit); console.warn(`[AssetLibrary] kit ${kit} unavailable:`, String(err)); },
      );
      this.pending.set(kit, p);
    }
    return p;
  }
}

export const library = new AssetLibrary();
