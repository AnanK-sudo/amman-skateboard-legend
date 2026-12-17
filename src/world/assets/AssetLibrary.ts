import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { CATALOG, KITS } from './catalog.gen';
import { lightAtNight } from '@/shaders/night';
import { toonify } from '@/shaders/GraffitiMaterial';

export interface KitLoader { load(url: string): Promise<THREE.Object3D> }
export interface Collider { center: THREE.Vector3Tuple; size: THREE.Vector3Tuple }

// The skater's body spans roughly this height; geometry above it (canopies, arms, umbrellas) must not block
const BODY_BAND = 1.6;
const MAX_SAMPLES = 20000;
const _v = new THREE.Vector3();
const _rel = new THREE.Matrix4();

function bodyCollider(node: THREE.Object3D): Collider | null {
  node.updateMatrixWorld(true);
  const inv = node.matrixWorld.clone().invert();
  const pts: THREE.Vector3[] = [];
  node.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.attributes.position;
    _rel.multiplyMatrices(inv, mesh.matrixWorld);
    const step = Math.max(1, Math.floor(pos.count / MAX_SAMPLES));
    for (let i = 0; i < pos.count; i += step) pts.push(_v.fromBufferAttribute(pos, i).applyMatrix4(_rel).clone());
  });
  const low = pts.filter((p) => p.y <= BODY_BAND);
  if (low.length === 0) return null;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of low) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const pad = 0.05;
  let top = 0;
  for (const p of pts) if (p.x >= x0 - pad && p.x <= x1 + pad && p.z >= z0 - pad && p.z <= z1 + pad) top = Math.max(top, p.y);
  const w = Math.max(x1 - x0, 0.1), d = Math.max(z1 - z0, 0.1);
  return { center: [(x0 + x1) / 2, top / 2, (z0 + z1) / 2], size: [w, top, d] };
}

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
      if (kit === 'facades') for (const m of [mesh.material].flat()) lightAtNight(m as THREE.MeshToonMaterial, 'facade');
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
    });
  }
}

export class AssetLibrary {
  private readonly loader: KitLoader;
  private readonly pending = new Map<string, Promise<void>>();
  private readonly roots = new Map<string, THREE.Object3D>();
  private readonly colliders = new Map<string, Collider | null>();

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

  /** Box around the geometry at skater body height, in the asset's local space; cached per id */
  colliderOf(id: string): Collider | null {
    if (this.colliders.has(id)) return this.colliders.get(id)!;
    const node = this.node(id);
    if (!node) return null;
    const c = bodyCollider(node);
    this.colliders.set(id, c);
    return c;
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
