import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { CATALOG, KITS } from './catalog.gen';
import { assetUrl } from '@/core/assetUrl';
import { lightAtNight } from '@/shaders/night';
import { leafy } from '@/shaders/leaves';
import { litMaterial, type Finish } from '@/shaders/GraffitiMaterial';
import { limestone } from '@/shaders/limestone';
import { rimLit } from '@/shaders/rim';
import { paintWindows, planWalls } from '@/shaders/windows';
import { windy } from '@/shaders/wind';
import { wettable } from '@/shaders/wet';
import { gritty } from '@/shaders/surface';
import { withArabicSign } from './shopSigns';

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

/** Kits that are not plain matte. The pictures on the buildings and roads carry enough to read their depth from */
const FINISH: Record<string, Finish> = {
  cars: { roughness: 0.42 },
  facades: { relief: 1.4 }, 'elbo-buildings': { relief: 1.4 }, 'urban-buildings': { relief: 1.4 },
  'urban-walls': { relief: 1.2 }, 'urban-roads': { relief: 0.8, roughness: 0.8 }, industrial: { relief: 0.8, roughness: 0.7 },
  cityprops: { roughness: 0.6 }, 'urban-street': { roughness: 0.65 }, pickups: { roughness: 0.55 },
};
/** Above the shop fronts, whose signs keep their colours */
const SHOPS_TOP = 4.4;
/** Buildings to face with stone, and from what height */
const STONE: Record<string, number> = { facades: SHOPS_TOP, 'elbo-buildings': SHOPS_TOP, 'urban-buildings': 0 };

const TARMAC = 0x8d8c8e, HEDGE = 0xaea98a;
/** Fronts with a shop in them, up to SHOPS_TOP. The flats stacked on top of them are stone all the way down */
const SHOP = /shop|shutter|corrugated|garage|building_5c/i;
/** Flats whose pale panes are too stained to pass for lit windows */
const PATCHY = /building_center|building_front2/;
/** Side and back walls of the big buildings: no shops in them, so stone from the ground up */
const BLANK = /^brick/i;
/** The square flats have windows on two sides; the other two are bands of brick this far apart */
const FLAT_STOREY = 4.25;
/** Their shopfronts are pictures of their own, and some signs reach past SHOPS_TOP: never stone */
const FRONT = /^Shops/;

function dress(src: THREE.Material, kit: string): THREE.Material {
  if (kit === 'elbo-buildings') (src as THREE.MeshStandardMaterial).map = withArabicSign((src as THREE.MeshStandardMaterial).map, src.name);
  const mat = litMaterial(src, FINISH[kit]);
  if (kit.startsWith('people/')) return rimLit(mat);
  // The kit's tarmac is as pale as the paving next to it
  if (kit === 'urban-roads' && mat.name === 'Road') { mat.color.set(TARMAC); return wettable(gritty(mat)); }
  if (kit === 'urban-roads') return wettable(mat);
  // Clipped box and laurel, not plastic: the pack's green is far too bright for a dusty street
  if (kit === 'hedges') { mat.color.set(HEDGE); return leafy(mat); }
  // Every tree in town gives in the wind: the higher, the more
  if (kit === 'trees') return windy(mat, 0.09, 'smoothstep(0.1, 3.5, position.y)');
  if (!(kit in STONE)) return mat;
  const flats = kit === 'facades' && !SHOP.test(mat.name), from = flats || BLANK.test(mat.name) ? 0 : FRONT.test(mat.name) ? 99 : STONE[kit];
  if (kit === 'elbo-buildings' && BLANK.test(mat.name)) return paintWindows(lightAtNight(limestone(mat, 0), 'wall'));
  const wall = lightAtNight(limestone(mat, from), 'facade', from, flats && !PATCHY.test(mat.name));
  return kit === 'urban-buildings' ? paintWindows(wall, FLAT_STOREY) : wall;
}

function gltfKitLoader(): KitLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return { load: async (url) => (await loader.loadAsync(url)).scene };
}

function prepare(root: THREE.Object3D, kit: string): void {
  root.updateMatrixWorld(true);
  for (const node of root.children) {
    const entry = CATALOG[kit.startsWith('people/') ? kit : `${kit}/${node.name}`];
    const castShadow = !entry || Math.max(...entry.size) >= SMALL;
    node.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (kit === 'elbo-buildings' && !Array.isArray(mesh.material) && BLANK.test(mesh.material.name)) planWalls(mesh, _rel.copy(node.matrixWorld).invert().multiply(mesh.matrixWorld).clone());
      if (kit === 'urban-buildings') planWalls(mesh, _rel.copy(node.matrixWorld).invert().multiply(mesh.matrixWorld).clone(), FLAT_STOREY, 0, (nx, nz) => Math.abs(nz) > Math.abs(nx));
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => dress(m, kit)) : dress(mesh.material, kit);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
    });
  }
}

export const kitUrl = (kit: string): string => assetUrl(KITS[kit]?.url ?? `assets/kits/${kit}.glb`);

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
      p = this.loader.load(kitUrl(kit)).then(
        (root) => { prepare(root, kit); this.roots.set(kit, root); },
        (err) => { this.pending.delete(kit); console.warn(`[AssetLibrary] kit ${kit} unavailable:`, String(err)); },
      );
      this.pending.set(kit, p);
    }
    return p;
  }
}

export const library = new AssetLibrary();
