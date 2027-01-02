import * as THREE from 'three';
import { Effect, EffectAttribute } from 'postprocessing';

export interface GradeLook { /** Times the light */ exposure: number; /** What the shade and the sunlit side lean to */ shadows: number; lights: number; /** How far they lean, 0 to 1 */ split: number; /** Times the strength of dull colours; strong ones are left as they are */ colour: number; contrast: number }

/** From light to picture, as film does it: bright colours fade to white, shade leans cool and light leans warm */
export class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', /* glsl */ `
      uniform float exposure, split, colour, contrast; uniform vec3 shadowTint, lightTint;
      // ACES as fitted by Stephen Hill
      vec3 film(vec3 c) {
        c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = film(max(inputColor.rgb, 0.0) * exposure * 1.55);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), eye = sqrt(l);
        c *= mix(vec3(1.0), mix(shadowTint, lightTint, smoothstep(0.1, 0.75, eye)), split);
        float most = max(c.r, max(c.g, c.b)), strong = (most - min(c.r, min(c.g, c.b))) / (most + 1e-4);
        l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, 1.0 + (colour - 1.0) * (1.0 - strong * 0.7));
        // Turned about a middle grey
        c = pow(max(c, 0.0) / 0.18, vec3(contrast)) * 0.18;
        outputColor = vec4(c / (1.0 + max(c - 0.8, 0.0) * 0.25), inputColor.a);
      }`, {
      uniforms: new Map<string, THREE.Uniform>([['exposure', new THREE.Uniform(1)], ['split', new THREE.Uniform(0.3)], ['colour', new THREE.Uniform(1)], ['contrast', new THREE.Uniform(1)], ['shadowTint', new THREE.Uniform(new THREE.Color())], ['lightTint', new THREE.Uniform(new THREE.Color())]]),
    });
  }

  set look({ exposure, shadows, lights, split, colour, contrast }: GradeLook) {
    const set = (k: string, v: number) => { this.uniforms.get(k)!.value = v; };
    set('exposure', exposure); set('split', split); set('colour', colour); set('contrast', contrast);
    // Tints, not dimmers: each is as bright as white
    for (const [k, hex] of [['shadowTint', shadows], ['lightTint', lights]] as const) {
      const c = (this.uniforms.get(k)!.value as THREE.Color).set(hex);
      c.multiplyScalar(1 / (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b));
    }
  }
}

/** Last of all: brings back the edge that smoothing took, and a breath of grain (a share of the light, or it would grey the night), so a clear sky has no steps in it */
export class FinishEffect extends Effect {
  constructor() {
    super('FinishEffect', /* glsl */ `
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        vec3 a = texture2D(inputBuffer, uv + vec2(texelSize.x, 0.0)).rgb, b = texture2D(inputBuffer, uv - vec2(texelSize.x, 0.0)).rgb, d = texture2D(inputBuffer, uv + vec2(0.0, texelSize.y)).rgb, e = texture2D(inputBuffer, uv - vec2(0.0, texelSize.y)).rgb;
        vec3 lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e)));
        // Less where there is an edge already, or it would get a halo
        vec3 w = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, vec3(1e-3)), 0.0, 1.0)) * -0.15;
        c = clamp((c + (a + b + d + e) * w) / (1.0 + 4.0 * w), 0.0, 1.0);
        vec3 q = fract(vec3(gl_FragCoord.xyx + mod(floor(time * 24.0), 64.0) * 17.0) * 0.1031); q += dot(q, q.yzx + 33.33); float speck = fract((q.x + q.y) * q.z) - 0.5;
        outputColor = vec4(c * (1.0 + speck * 0.07) + speck * 0.0008, inputColor.a);
      }`, { attributes: EffectAttribute.CONVOLUTION });
  }
}
