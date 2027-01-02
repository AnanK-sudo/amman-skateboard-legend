import * as THREE from 'three';
import { patch, worldVaryings } from './patch';
import { SCAN_PARS, scanUniforms } from './scans';

/** The white, cream and rosy stone that Amman's buildings have to be faced with */
const STONES = [[0.8, 0.71, 0.56], [0.84, 0.77, 0.64], [0.79, 0.67, 0.53], [0.82, 0.74, 0.61]];

/** Repaints brick, plum cladding and grey granite as limestone, and leaves dark glass, awnings and coloured frames alone. from: metres above the street, clear of the shop fronts */
export function limestone<T extends THREE.Material>(mat: T, from = 0): T {
  const stone = STONES[[...mat.name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % STONES.length];
  return patch(mat, `limestone-${from}-${stone[0]}`, (shader) => {
    worldVaryings(shader);
    Object.assign(shader.uniforms, scanUniforms('blocks'));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${SCAN_PARS}vec2 stoneLean = vec2(0.0);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (abs(vWorldN.y) < 0.5) normal = scanLean(normal, normalize(vWorldN), stoneLean, false);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        float light = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        vec3 c = diffuseColor.rgb;
        // Red and plum both have far less green or blue than red; granite has hardly any colour at all, and pale panes are left as they are
        float red = smoothstep(0.015, 0.07, max(c.r - c.b, (c.r - c.g) * 1.4));
        float grey = 0.85 * (1.0 - smoothstep(0.42, 0.55, light)) * (1.0 - smoothstep(0.45, 0.8, (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) / (light + 0.02)));
        float brick = max(red, grey) * smoothstep(0.012, 0.05, light) * smoothstep(${from.toFixed(2)}, ${(from + 0.05).toFixed(2)}, vWorldP.y);
        // Courses still read through it, softer than in brick
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${stone.map((v) => v.toFixed(3)).join(', ')}) * (0.38 + 0.8 * sqrt(light)), brick * 0.92);
        // The face of the stone itself, hewn by hand
        if (scanned > 0.5 && abs(vWorldN.y) < 0.5) {
          vec2 sp = (abs(vWorldN.x) > abs(vWorldN.z) ? vWorldP.zy : vWorldP.xy) / 2.4;
          float near = brick * scanned * (1.0 - 0.6 * smoothstep(30.0, 110.0, vViewPosition.z));
          diffuseColor.rgb *= mix(vec3(1.0), scanColour(texture2D(scanShade, sp).rgb), near * 0.7);
          stoneLean = (texture2D(scanRelief, sp).rg * 2.0 - 1.0) * near * 0.9;
        }
      }`);
  });
}
