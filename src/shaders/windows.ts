import * as THREE from 'three';
import { patch } from './patch';
import { nightLevel } from './night';
import { DULL } from './surface';

/** Metres from floor to floor, and how wide a bay the windows are spread over */
const STOREY = 3, BAY = 3.3;
/** The lowest sill stays clear of the street */
const BASE = 0.5;

/** The third number of a wall is its storeys, and this many times the draw */
const DRAWS = 64;

const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _turn = new THREE.Matrix3();

/**
 * Tells every upright face where it is on its own wall: bays along it, storeys up it, how many storeys fit, and the width of a bay in metres.
 * No storeys means no windows. only: keeps the windows to faces that look that way. draw: walls of one size with another number here get other windows
 */
export function planWalls(mesh: THREE.Mesh, toBuilding: THREE.Matrix4, storey = STOREY, base = BASE, only?: (nx: number, nz: number) => boolean, bayWidth = BAY, draw = 0): void {
  const { position, normal } = mesh.geometry.attributes;
  if (!position || !normal || mesh.geometry.attributes.wall) return;
  _turn.getNormalMatrix(toBuilding);
  const walls = new Map<string, { lo: number; hi: number; top: number; at: [number, number, number][] }>();
  for (let i = 0; i < position.count; i++) {
    _n.fromBufferAttribute(normal, i).applyMatrix3(_turn).normalize();
    if (Math.abs(_n.y) > 0.4 || (only && !only(_n.x, _n.z))) continue;
    _p.fromBufferAttribute(position, i).applyMatrix4(toBuilding);
    const alongZ = Math.abs(_n.x) > Math.abs(_n.z), t = alongZ ? _p.z : _p.x;
    const key = alongZ ? (_n.x > 0 ? 'e' : 'w') : (_n.z > 0 ? 's' : 'n');
    const wall = walls.get(key) ?? { lo: Infinity, hi: -Infinity, top: 0, at: [] };
    wall.lo = Math.min(wall.lo, t); wall.hi = Math.max(wall.hi, t); wall.top = Math.max(wall.top, _p.y);
    wall.at.push([i, t, _p.y]);
    walls.set(key, wall);
  }
  const out = new Float32Array(position.count * 4);
  for (const { lo, hi, top, at } of walls.values()) {
    const bays = Math.max(1, Math.floor((hi - lo) / bayWidth)), bay = (hi - lo) / bays, storeys = Math.floor((top - base) / storey + 0.05);
    if (hi - lo < 2) continue;
    for (const [i, t, y] of at) out.set([(t - lo) / bay, (y - base) / storey, storeys && storeys + draw * DRAWS, bay], i * 4);
  }
  mesh.geometry.setAttribute('wall', new THREE.BufferAttribute(out, 4));
}

/** Windows on the walls planned by planWalls: a stone surround, a sill, glass set back, and the roller shutter every flat in Amman has */
export function paintWindows<T extends THREE.MeshStandardMaterial>(mat: T, storey = STOREY): T {
  return patch(mat, `windows-${storey}`, (shader) => {
    shader.uniforms.nightLevel = nightLevel;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 wall; varying vec4 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = wall;');
    // Photographed windows light up by a rule of their own, which would find these as well
    const lit = shader.fragmentShader.includes('uniform float nightLevel;') ? '' : 'uniform float nightLevel;';
    const rough = shader.fragmentShader.includes(DULL) ? DULL : '#include <roughnessmap_fragment>';
    shader.fragmentShader = shader.fragmentShader
      .replace('if (nightLevel > 0.0 && abs(vWorldN.y) < 0.5) {', 'if (nightLevel > 0.0 && abs(vWorldN.y) < 0.5 && vWall.z < 0.5) {')
      .replace('#include <common>', `#include <common>
varying vec4 vWall;
${lit}
vec3 roomLight = vec3(0.0);
float roomHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
// 1 inside a box this far from the middle, in metres
float inBox(vec2 d, vec2 size, vec2 soft) { vec2 e = 1.0 - smoothstep(size - soft, size + soft, abs(d)); return e.x * e.y; }`)
      .replace(rough, `${rough}
      if (vWall.z > 0.5 && vWall.y > 0.0 && vWall.y < mod(floor(vWall.z + 0.5), ${DRAWS}.0)) {
        vec2 cell = floor(vWall.xy), m = (fract(vWall.xy) - vec2(0.5, 0.52)) * vec2(vWall.w, ${storey.toFixed(2)});
        // Walls of another size draw other lots. Rounded, as the last digits drift from pixel to pixel
        float kind = floor(vWall.w * 40.0 + 0.5);
        // Folded: sines of numbers in the millions come out much the same
        vec2 lot = cell + vec2(kind, mod(floor(vWall.z + 0.5) * 13.0, 101.0));
        float a = roomHash(lot), b = roomHash(lot + 17.0), c = roomHash(vec2(cell.x + kind, 4.0));
        vec2 soft = max(fwidth(vWall.xy) * vec2(vWall.w, ${storey.toFixed(2)}), vec2(0.004));
        float near = 1.0 - smoothstep(0.25, 0.7, max(soft.x, soft.y));
        // Stairs and bathrooms get the narrow ones, and all the way up
        vec2 size = c < 0.2 ? vec2(0.32, 0.42) : vec2(0.62, 0.72);
        if (a > 0.1) {
          float frame = inBox(m, size + 0.13, soft), pane = inBox(m, size, soft), sill = inBox(m + vec2(0.0, size.y + 0.17), vec2(size.x + 0.2, 0.05), soft);
          float under = inBox(m + vec2(0.0, size.y + 0.42), vec2(size.x + 0.1, 0.22), vec2(0.05, 0.2));
          diffuseColor.rgb *= 1.0 - 0.16 * under;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.68, 0.57), max(frame, sill) * 0.85);
          // How far the shutter is let down
          float drop = c < 0.2 || b < 0.35 ? 0.0 : b < 0.6 ? 1.0 : (b - 0.6) * 2.0, edge = size.y - drop * size.y * 2.0;
          float slat = 0.9 + 0.1 * sin(m.y * 90.0) * smoothstep(0.03, 0.01, soft.y);
          float shut = smoothstep(edge - soft.y, edge + soft.y, m.y) * step(0.01, drop);
          float bar = c < 0.2 ? 0.0 : 1.0 - smoothstep(0.025 - soft.x, 0.025 + soft.x, abs(m.x));
          // Set back into the wall: shaded under the lintel and down the side away from the sun
          float shade = 1.0 - 0.55 * smoothstep(size.y - 0.2, size.y, m.y) - 0.25 * smoothstep(size.x - 0.1, size.x, m.x);
          vec3 glass = mix(vec3(0.045, 0.06, 0.075), vec3(0.2, 0.25, 0.29), smoothstep(-0.7, 0.9, m.y + a * 0.6 - 0.3));
          glass = mix(glass, vec3(0.5, 0.49, 0.46), bar * 0.8);
          vec3 fill = mix(glass, vec3(0.56, 0.54, 0.49) * slat, shut) * shade;
          diffuseColor.rgb = mix(diffuseColor.rgb, fill, pane * mix(0.75, 1.0, near));
          roughnessFactor = mix(roughnessFactor, 0.25, pane * (1.0 - shut) * near);
          roomLight = mix(vec3(1.0, 0.46, 0.13), vec3(1.0, 0.68, 0.34), b) * pane * (1.0 - shut) * (1.0 - bar * 0.7) * step(0.45, roomHash(lot + 5.0)) * nightLevel * 0.55;
        }
      }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += roomLight;');
  });
}
