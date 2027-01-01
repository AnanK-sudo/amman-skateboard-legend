import * as THREE from 'three';
import { windy } from '@/shaders/wind';
import { nightLevel } from '@/shaders/night';
import { patch } from '@/shaders/patch';
import { grow, growCypress, growPalm, growTuft, SPECIES, type Detail, type Grown } from './grow';
import { Patch, placed, Stand } from './farView';
import { bark, frondHalf, sprig } from './leafCards';

export type PlantKind = 'olive' | 'jacaranda' | 'palm' | 'cypress';
export interface Plant { kind: PlantKind; x: number; z: number; y?: number; size?: number }

/** Trees of a kind differ: this many are grown of each */
const VARIANTS = 3;
const DETAILS = [0, 1, 2] as const;
/** Metres from the eye that a tree, and a square of lawn, is drawn whole and then half as finely */
const TREE_UNTIL = [26, 75], LAWN_UNTIL = [7, 34];
/** The side of a square of lawn, and how much of it is left at each level */
const SQUARE = 8, LAWN_SHARE = [1, 1, 0.75];
const LEAVES: Record<PlantKind, { color: number; back: number; map: () => THREE.Texture; by: number }> = {
  olive: { color: 0x8d9b73, back: 0.5, map: () => sprig(46, 0.2, 0.026), by: 0.075 },
  jacaranda: { color: 0x9c8fb8, back: 0.55, map: () => sprig(70, 0.12, 0.05, 8), by: 0.09 },
  palm: { color: 0x86a05c, back: 0.6, map: frondHalf, by: 0.34 },
  cypress: { color: 0x55704a, back: 0.25, map: () => sprig(95, 0.13, 0.02, 21), by: 0.05 },
};

/** Light comes through a leaf from behind, yellower than it went in */
function translucent<T extends THREE.MeshStandardMaterial>(mat: T, back: number): T {
  return patch(mat, `translucent-${back}`, (shader) => {
    shader.uniforms.nightLevel = nightLevel;
    shader.fragmentShader = `uniform float nightLevel;\n${shader.fragmentShader}`.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
      #if NUM_DIR_LIGHTS > 0
      {
        float through = pow(max(dot(normalize(vViewPosition), -directionalLights[0].direction), 0.0), 3.0) * 0.9 + 0.12;
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.15, 1.1, 0.5) * through * ${back.toFixed(2)} * 0.32 * (1.0 - nightLevel * 0.8);
        reflectedLight.directDiffuse *= 1.0 - nightLevel * 0.35;
      }
      #endif`);
  });
}

let kinds: Record<PlantKind, { grown: Grown[][]; wood: THREE.Material; leaf: THREE.Material }> | null = null;
function nursery() {
  if (kinds) return kinds;
  const woody = (map: THREE.Texture, color: number) => new THREE.MeshStandardMaterial({ map, color, bumpMap: map, bumpScale: 2, roughness: 0.95 });
  const wood = woody(bark(false), 0x8f7f6b), ringed = woody(bark(true), 0x9d8767);
  const make = (kind: PlantKind, growOne: (seed: number, detail: Detail) => Grown) => {
    const { color, back, map, by } = LEAVES[kind];
    const leaf = translucent(windy(new THREE.MeshStandardMaterial({ map: map(), color, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.62 }), by, 'loose'), back);
    // Both sides of a card are lit as the crown is, not as the card lies
    patch(leaf, 'crown-lit', (shader) => {
      shader.vertexShader = `attribute float loose;\n${shader.vertexShader}`;
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    });
    return { grown: Array.from({ length: VARIANTS }, (_, i) => DETAILS.map((d) => growOne(i * 31 + 5, d))), wood: kind === 'palm' ? ringed : wood, leaf };
  };
  return (kinds = {
    olive: make('olive', (s, d) => grow(SPECIES.olive, s, d)), jacaranda: make('jacaranda', (s, d) => grow(SPECIES.jacaranda, s, d)),
    palm: make('palm', (s, d) => growPalm(s, 5.4 + (s % 7) * 0.3, d)), cypress: make('cypress', (s, d) => growCypress(s, 6 + (s % 5) * 0.4, d)),
  });
}

/** Trees grown by rule rather than modelled, drawn a kind at a time */
export function plantTrees(plants: Plant[]): THREE.Group {
  const group = new THREE.Group(), stock = nursery(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
  group.name = 'grown trees';
  const beds = new Map<string, Plant[]>();
  plants.forEach((p, i) => { const key = `${p.kind}|${i % VARIANTS}`; beds.set(key, [...(beds.get(key) ?? []), p]); });
  for (const [key, list] of beds) {
    const [kind, v] = key.split('|'), { grown, wood, leaf } = stock[kind as PlantKind], one = grown[+v];
    const matrices = list.map((p) => {
      const s = (p.size ?? 1) * (0.92 + ((p.x * 7.3 + p.z * 3.1) % 1 + 1) % 1 * 0.16);
      return placed(at.set(p.x, p.y ?? 0, p.z), q.setFromAxisAngle(up, p.x * 2.1 + p.z), size.setScalar(s));
    }), colors = list.map((p) => new THREE.Color().setScalar(0.88 + (Math.abs(p.x * 1.7 + p.z * 5.9) % 1) * 0.2));
    new Stand(group, one.map((g) => g.wood), wood, matrices, colors, TREE_UNTIL);
    new Stand(group, one.map((g) => g.leaves), leaf, matrices, colors, TREE_UNTIL);
  }
  return group;
}

let blade: THREE.MeshStandardMaterial | null = null;
/** Lawn over some rectangles, a tuft at a time and a square at a time, dry in places */
export function lawn(areas: { x: number; z: number; w: number; d: number; y: number }[], perMetre: number): THREE.Group {
  blade ??= (() => {
    const mat = translucent(windy(new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.75 }), 0.1, 'uv.y * uv.y'), 0.8);
    mat.defines = { ...mat.defines, USE_UV: '' };
    return patch(mat, 'blade', (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= mix(0.45, 1.15, vUv.y);'); });
  })();
  let seed = 99;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), squares = new Map<string, [number, number, number][]>();
  for (const a of areas) for (let i = 0; i < a.w * a.d * perMetre; i++) {
    const x = a.x + (rnd() - 0.5) * a.w, z = a.z + (rnd() - 0.5) * a.d, key = `${Math.floor(x / SQUARE)}|${Math.floor(z / SQUARE)}`, spots = squares.get(key);
    if (spots) spots.push([x, a.y, z]); else squares.set(key, [[x, a.y, z]]);
  }
  const group = new THREE.Group(), shapes = DETAILS.map((d) => growTuft(4, d));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3(), color = new THREE.Color(), dry = new THREE.Color(0xb7a468);
  group.name = 'lawn';
  for (const spots of squares.values()) {
    const mesh = new THREE.InstancedMesh(shapes[0], blade, spots.length);
    spots.forEach(([x, y, z], i) => {
      const patchy = 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(z * 0.7) * 2);
      mesh.setMatrixAt(i, m.compose(at.set(x, y - 0.01, z), q.setFromAxisAngle(up, rnd() * 6.28), size.set(1, 0.7 + rnd() * 0.7, 1)));
      mesh.setColorAt(i, color.setHex(0x7f9448).lerp(dry, patchy * 0.45 + rnd() * 0.2).multiplyScalar(0.8 + rnd() * 0.35));
    });
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    new Patch(mesh, shapes, LAWN_UNTIL, LAWN_SHARE);
    group.add(mesh);
  }
  return group;
}
