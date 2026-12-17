import * as THREE from 'three';
import { TILING } from '@/world/assets/catalog.gen';
import { createSurface, type SurfaceKind } from './surface';

function makeRamp(steps: number[]): THREE.DataTexture {
  const data = new Uint8Array(steps);
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

// Shared ramps -- allocated once, reused across all materials
const ramp2 = makeRamp([80, 240]);          // concrete: shadow + highlight
const ramp3 = makeRamp([70, 160, 240]);     // stone: shadow + mid + highlight
const ramp3warm = makeRamp([75, 165, 242]); // paving/graffiti: same 3-tone, warmer feel

export const RAMPS = { r2: ramp2, r3: ramp3, r3warm: ramp3warm };

const toonCache = new WeakMap<THREE.Material, THREE.MeshToonMaterial>();

interface MaterialLike extends THREE.Material {
  map?: THREE.Texture | null;
  color?: THREE.Color;
}

export function toonify(src: THREE.Material, ramp: THREE.DataTexture = ramp3): THREE.MeshToonMaterial {
  const hit = toonCache.get(src);
  if (hit) return hit;
  const m = src as MaterialLike;
  const cutout = src.transparent && !!m.map;
  const alphaTest = src.alphaTest || (cutout ? 0.5 : 0);
  const out = new THREE.MeshToonMaterial({
    name: src.name,
    color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
    map: m.map ?? null,
    gradientMap: ramp,
    alphaTest,
    transparent: src.transparent && !cutout,
    // Some kits export cutouts with opacity 0, which hides every pixel but still casts a shadow
    opacity: src.opacity < alphaTest ? 1 : src.opacity,
    side: src.side,
    vertexColors: src.vertexColors,
  });
  toonCache.set(src, out);
  return out;
}

const tilingCache = new Map<string, THREE.MeshToonMaterial>();
const texLoader = new THREE.TextureLoader();

/** Textures too small to cover a plaza or a ramp; these are drawn in the shader instead. light: how much of the tint comes back */
const DRAWN: Partial<Record<keyof typeof TILING, { kind: SurfaceKind; light: number }>> = {
  concrete_bare: { kind: 'concrete', light: 0.44 }, sidewalk: { kind: 'paving', light: 0.36 }, stonewall: { kind: 'stone', light: 0.5 },
  stucco: { kind: 'plaster', light: 0.56 }, asphalt: { kind: 'asphalt', light: 0.2 },
};

// Expects geometry from worldUV.ts, whose UVs are in meters
export function createTexturedToon(name: keyof typeof TILING, tileMeters: number, tint = 0xffffff, ramp: THREE.DataTexture = ramp3): THREE.MeshToonMaterial {
  const drawn = DRAWN[name];
  if (drawn) return createSurface(drawn.kind, tint, ramp, drawn.light);
  const key = `${name}|${tileMeters}|${tint}|${ramp.uuid}`;
  const hit = tilingCache.get(key);
  if (hit) return hit;
  const map = texLoader.load(import.meta.env.BASE_URL + TILING[name]);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(1 / tileMeters, 1 / tileMeters);
  const mat = new THREE.MeshToonMaterial({ color: tint, map, gradientMap: ramp });
  tilingCache.set(key, mat);
  return mat;
}

export function createGraffitiMaterial(baseColor: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color: baseColor, gradientMap: ramp3 });
}

// Emissive neon -- stays MeshStandardMaterial so it blooms in postprocessing
const neons = new Map<string, THREE.MeshStandardMaterial>();

export function createNeonMaterial(color: number, intensity = 2): THREE.MeshStandardMaterial {
  const key = `${color}|${intensity}`;
  const hit = neons.get(key);
  if (hit) return hit;
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    metalness: 0.5,
    roughness: 0.3,
  });
  neons.set(key, mat);
  return mat;
}

export function createStoneMaterial(baseColor: number, _roughness = 0.88): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color: baseColor, gradientMap: ramp3 });
}

export function createConcreteMaterial(baseColor: number): THREE.MeshToonMaterial {
  return createSurface('concrete', baseColor, ramp3, 0.72);
}

// PBR variants replaced with toon -- normal/roughness maps don't read in toon shading
export function createPBRConcreteMaterial(_repeat = 6): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color: 0xa09888, gradientMap: ramp2 });
}

export function createPBRStoneMaterial(_repeat = 3): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color: 0x9a8a70, gradientMap: ramp3 });
}

export function createPBRPavingMaterial(_repeat = 4): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color: 0x8a7e68, gradientMap: ramp3warm });
}
