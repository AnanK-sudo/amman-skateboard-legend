import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { AssetLibrary } from '@/world/assets/AssetLibrary';

/** `head`: head bone height in meters to scale to, for models built at another size or in other units */
export interface SkinDef { id: string; name: string; character: string | null; head?: number }
export interface LoadedSkin { root: THREE.Object3D; tintable: boolean }

/** Characters PSX riders; `character: null` is the original skater, the only one on GitHub Pages */
export const SKINS: SkinDef[] = [
  { id: 'teta', name: 'Teta', character: 'Character_51_Female' },
  { id: 'jiddo', name: 'Jiddo', character: 'Character_30' },
  { id: 'street', name: 'Street', character: 'Character_Male_55' },
  { id: 'punk', name: 'Punk', character: 'Character_Female_04' },
  { id: 'police', name: 'Police', character: 'Character_18_Police' },
  { id: 'firefighter', name: 'Firefighter', character: 'Character_23_Firefighter' },
  { id: 'doctor', name: 'Doctor', character: 'Character_23_Female_Doctor' },
  { id: 'sheriff', name: 'Sheriff', character: 'Character_Sheriff_N' },
  { id: 'killer', name: 'Killer', character: 'Character_Killer' },
  { id: 'clown', name: 'Clown', character: 'Character_Killer_07' },
  { id: 'bear', name: 'Bear', character: 'Character_Killer_10' },
  { id: 'alien', name: 'Alien', character: 'Character_Monster', head: 1.62 },
  { id: 'bigfoot', name: 'Bigfoot', character: 'Character_Monster_08', head: 1.85 },
  { id: 'original', name: 'Original', character: null },
];

export const SKIN_CHARACTERS = new Set(SKINS.flatMap((s) => (s.character ? [`people/${s.character}`] : [])));

export function availableSkins(peopleOn: boolean): SkinDef[] {
  return peopleOn ? SKINS : SKINS.filter((s) => !s.character);
}

export function skinById(id: string, list: SkinDef[]): SkinDef {
  return list.find((s) => s.id === id) ?? list[0];
}

type SkinLib = Pick<AssetLibrary, 'preload' | 'instance' | 'has'>;

export class SkinLoader {
  private readonly lib: SkinLib;
  private readonly loadOriginal: () => Promise<THREE.Object3D>;
  private original: Promise<THREE.Object3D> | null = null;
  private originalInGame: THREE.Object3D | null = null;
  private readonly people = new Map<string, THREE.Object3D>();

  constructor(lib: SkinLib, loadOriginal: () => Promise<THREE.Object3D>) {
    this.lib = lib;
    this.loadOriginal = loadOriginal;
  }

  /** The in-game rider; a character that fails to load falls back to the original skater */
  async load(def: SkinDef): Promise<LoadedSkin> {
    if (def.character) {
      const id = `people/${def.character}`;
      const root = this.people.get(id) ?? (await this.person(def));
      if (root) {
        this.people.set(id, root);
        return { root, tintable: false };
      }
    }
    const pristine = await this.originalRoot();
    this.originalInGame ??= cloneSkinned(pristine);
    return { root: this.originalInGame, tintable: true };
  }

  /** Whether this very rider can be shown, and not another in their place */
  async has(def: SkinDef): Promise<boolean> {
    if (!def.character) return this.originalRoot().then(() => true, () => false);
    const id = `people/${def.character}`;
    await this.lib.preload([id]);
    return this.lib.has(id);
  }

  /** A copy in rest pose: the in-game rider is posed, and a rig built on a posed copy would take that pose as rest */
  async fresh(def: SkinDef): Promise<THREE.Object3D> {
    const root = def.character ? await this.person(def) : null;
    return root ?? cloneSkinned(await this.originalRoot());
  }

  private async person(def: SkinDef): Promise<THREE.Object3D | null> {
    const id = `people/${def.character}`;
    await this.lib.preload([id]);
    const root = this.lib.instance(id);
    const head = root?.getObjectByName('mixamorigHead');
    if (root && head && def.head) {
      root.updateMatrixWorld(true);
      root.scale.setScalar(def.head / root.worldToLocal(head.getWorldPosition(new THREE.Vector3())).y);
    }
    return root;
  }

  private originalRoot(): Promise<THREE.Object3D> {
    // Without internet it may fail now and work later
    this.original ??= this.loadOriginal().catch((err) => { this.original = null; throw err; });
    return this.original;
  }
}

export class SkinSwitcher {
  private readonly loader: Pick<SkinLoader, 'load' | 'has'>;
  private readonly apply: (skin: LoadedSkin) => void;
  private asked = 0;
  private worn = 0;

  constructor(loader: Pick<SkinLoader, 'load' | 'has'>, apply: (skin: LoadedSkin) => void) {
    this.loader = loader;
    this.apply = apply;
  }

  /** Somebody else stands in for a rider that fails to load */
  pick(def: SkinDef): Promise<void> { return this.put(def, ++this.asked); }

  /** False when that rider cannot be had: the one on the board stays. `taken` runs once they are on it */
  async swap(def: SkinDef, taken: () => void): Promise<boolean> {
    const n = ++this.asked;
    if (!(await this.loader.has(def))) return false;
    await this.put(def, n, taken);
    return true;
  }

  /** The last one asked for that could be had wins, in whatever order they load */
  private async put(def: SkinDef, n: number, taken?: () => void): Promise<void> {
    const skin = await this.loader.load(def);
    if (n < this.worn) return;
    this.worn = n;
    this.apply(skin);
    taken?.();
  }
}
