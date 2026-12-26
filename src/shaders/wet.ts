import type * as THREE from 'three';
import { patch, worldVaryings } from './patch';
import { surfaceNoise } from './surface';

/** How much of the ground is wet, 0 to 1: shopkeepers hose the pavements down, and it has hardly dried by dark */
export const wetness = { value: 0 };
/** 0 where nothing reads the mirrors: then the picture stays solid, as a page behind it would show through */
export const mirrors = { value: 1 };

/**
 * Tells ReflectionPass how much of a mirror a surface is, by leaving that much out of the picture's alpha, which nothing else reads.
 * Glass, smoke and light drawn over it later cover it up by themselves. mirror is GLSL, from 0 to 1
 */
export function mirrored<T extends THREE.Material>(mat: T, mirror: string): T {
  return patch(mat, 'mirrored', (shader) => {
    shader.uniforms.mirrors = mirrors;
    shader.fragmentShader = `uniform float mirrors;\n${shader.fragmentShader}`;
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.a = 1.0 - clamp(${mirror}, 0.0, 1.0) * mirrors;`);
  });
}

/** Puddles where the ground dips, damp round their edges. Only on ground that lies level. gloss: how polished it is when it is dry */
export function wettable<T extends THREE.MeshStandardMaterial>(mat: T, gloss = 0): T {
  patch(mat, 'wet', (shader) => {
    shader.uniforms.wetNoise = { value: surfaceNoise() };
    shader.uniforms.wetness = wetness;
    worldVaryings(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nuniform sampler2D wetNoise; uniform float wetness; float puddle = 0.0, damp = 0.0;')
      .replace('#include <normal_fragment_begin>', `
        if (vWorldN.y > 0.985) {
          float dip = texture2D(wetNoise, vWorldP.xz * 0.0071 + 0.13).g * 0.62 + texture2D(wetNoise, vWorldP.xz * 0.031).g * 0.3 + texture2D(wetNoise, vWorldP.xz * 0.21).r * 0.08;
          float line = mix(0.92, 0.5, wetness);
          puddle = smoothstep(line, line + 0.035, dip); damp = smoothstep(line - 0.09, line + 0.01, dip);
          diffuseColor.rgb *= mix(1.0, 0.56, damp);
          roughnessFactor = mix(mix(roughnessFactor, roughnessFactor * 0.62, damp), 0.045, puddle);
        }
        #include <normal_fragment_begin>`)
      // Water lies flat over whatever is under it
      .replace('#include <lights_physical_fragment>', 'normal = normalize(mix(normal, nonPerturbedNormal, puddle));\n#include <lights_physical_fragment>')
      // A lamp in a puddle shines, and no more: past a point the glint only gets rounder
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 glint = reflectedLight.directSpecular; reflectedLight.directSpecular = glint / (1.0 + max(glint.r, max(glint.g, glint.b)) * 0.55 * max(puddle, damp)); }');
  });
  return mirrored(mat, `vWorldN.y > 0.985 ? max(puddle, max(damp * 0.5, ${gloss.toFixed(2)})) : 0.0`);
}
