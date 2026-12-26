import * as THREE from 'three';
import { BASIN } from '@/world/zones/layouts/connectors';
import { patch, worldVaryings } from '@/shaders/patch';
import { mirrored } from '@/shaders/wet';
import { surfaceNoise } from '@/shaders/surface';

export const WAVES = 56;
/** Metres after which the waves repeat */
export const TILE = 9;

export const waterUniforms = {
  seaMap: { value: null as THREE.Texture | null }, rippleMap: { value: null as THREE.Texture | null },
  /** Middle and size of the basin, and how high the water stands in it */
  basin: { value: new THREE.Vector4(BASIN.x, BASIN.z, BASIN.w, BASIN.d) }, waterAt: { value: BASIN.water },
};

/** seaAt: slope in xy, height, and how much the surface bends, at a place on the water. Twice over, turned and shrunk, so the tile does not show */
export const SEA_AT = /* glsl */ `
  uniform sampler2D seaMap, rippleMap; uniform vec4 basin; uniform float waterAt;
  vec4 seaAt(vec2 p) {
    vec4 a = texture2D(seaMap, p / ${TILE.toFixed(1)});
    vec4 b = texture2D(seaMap, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 4.1 + 0.37);
    vec2 back = vec2(b.x * 0.8 + b.y * 0.6, -b.x * 0.6 + b.y * 0.8), at = (p - basin.xy) / basin.zw + 0.5;
    vec2 e = 1.0 / vec2(textureSize(rippleMap, 0));
    vec2 run = vec2(texture2D(rippleMap, at + vec2(e.x, 0.0)).x - texture2D(rippleMap, at - vec2(e.x, 0.0)).x, texture2D(rippleMap, at + vec2(0.0, e.y)).x - texture2D(rippleMap, at - vec2(0.0, e.y)).x) / (2.0 * e * basin.zw);
    return vec4(a.xy + back * 0.55 + run, a.z + b.z * 0.4, a.w + b.w * 0.45);
  }`;

const FLOOR = /* glsl */ `
  vec4 sw = seaAt(vWorldP.xz);
  vec3 waveN = normalize(vec3(-sw.x, 1.0, -sw.y)), look = normalize(vWorldP - cameraPosition);
  {
    // Down through the surface to the tiles
    vec3 down = refract(look, waveN, 0.75);
    vec2 f = vWorldP.xz + down.xz / max(-down.y, 0.2) * 0.42;
    vec2 cell = f / 0.16, id = floor(cell), q = abs(fract(cell) - 0.5);
    float soft = max(fwidth(cell.x), fwidth(cell.y)), one = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
    float grout = smoothstep(0.44 - soft, 0.47, max(q.x, q.y)) * (1.0 - smoothstep(0.3, 1.0, soft));
    // Eight-pointed stars, two squares laid over each other, a tile thick in outline
    vec2 s = (fract((id + 0.5) / 20.0) - 0.5) * 20.0;
    float square = max(abs(s.x), abs(s.y)), turned = (abs(s.x) + abs(s.y)) * 0.7071, star = min(square, turned);
    float ring = step(5.0, star) * step(star, 6.1), heart = step(star, 2.1);
    vec3 tile = mix(vec3(0.02, 0.2, 0.25), vec3(0.03, 0.33, 0.36), one);
    tile = mix(tile, vec3(0.62, 0.66, 0.6) * (0.85 + 0.2 * one), ring);
    tile = mix(tile, vec3(0.02, 0.07, 0.24) * (0.8 + 0.5 * one), max(heart, step(6.1, star) * step(star, 7.2)));
    // A pale band along the walls
    vec2 rim = basin.zw * 0.5 - abs(vWorldP.xz - basin.xy);
    tile = mix(tile, vec3(0.6, 0.63, 0.57) * (0.85 + 0.2 * one), step(min(rim.x, rim.y), 0.62) * step(0.3, min(rim.x, rim.y)));
    tile = mix(tile, vec3(0.3, 0.36, 0.34), grout * 0.7);
    // Light the waves gather and spread on the way down
    vec4 over = seaAt(f);
    float net = 1.0 / max(0.3, 1.0 - over.w * 0.2);
    diffuseColor.rgb = tile * mix(vec3(0.75, 0.95, 1.0), vec3(1.0), 0.4) * clamp(net * net, 0.35, 3.2);
    float torn = texture2D(rippleMap, (vWorldP.xz - basin.xy) / basin.zw + 0.5).z;
    // Torn into froth: whole where it is thick, only the crests of the noise where it thins out
    float fizz = texture2D(froth, vWorldP.xz * 1.15 + sw.xy * 0.05).r * 0.55 + texture2D(froth, vWorldP.zx * 0.37 + 0.2).r * 0.45, thick = smoothstep(0.08, 0.8, torn);
    foam = thick * smoothstep(0.62 - thick * 0.5, 0.78 - thick * 0.25, fizz);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.88, 0.88), foam * 0.75);
  }`;

/** The surface of the basin: a flat plane whose waves, tiles and light are all in here */
export function waterMaterial(): THREE.MeshStandardMaterial {
  const mat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.07, metalness: 0 }), 'water', (shader) => {
    Object.assign(shader.uniforms, waterUniforms, { froth: { value: surfaceNoise() } });
    worldVaryings(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\nuniform sampler2D froth;\n${SEA_AT}\nfloat foam = 0.0;`)
      .replace('#include <map_fragment>', FLOOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.7, foam);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(waveN, 0.0)).xyz);');
  });
  return mirrored(mat, '1.0 - foam * 0.8');
}
