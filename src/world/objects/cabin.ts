import * as THREE from 'three';
import { nightLevel } from '@/shaders/night';
import { patch } from '@/shaders/patch';

/** Where somebody sits: the middle of the head, in the vehicle's own metres. who: any number for a person, their clothes go by it, or null for an empty seat */
export interface Seat { x: number; y: number; z: number; who: number | null }
export interface Cabin {
  /** The room behind the glass: half its width, its back and front, where the windows begin, and the roof */
  half: number; back: number; front: number; belt: number; roof: number;
  /** Twelve at most, whoever drives first */
  seats: Seat[];
  /** How bright its lamp is at night. Buses leave theirs on */
  lamp?: number;
  /** A van: nothing but its lining behind the seats */
  blind?: boolean;
}

/** A shader has its loops counted beforehand */
export const MOST_SEATS = 12;

/** Colours of a head, its hair and its clothes, by a number */
const LOOKS = `
vec3 cabShirt(float n) { float k = fract(n * 0.37 + 0.11); return k < 0.2 ? vec3(0.62, 0.6, 0.56) : k < 0.4 ? vec3(0.09, 0.13, 0.24) : k < 0.55 ? vec3(0.36, 0.1, 0.09) : k < 0.72 ? vec3(0.13, 0.13, 0.14) : k < 0.86 ? vec3(0.2, 0.28, 0.22) : vec3(0.5, 0.4, 0.26); }
vec3 cabHair(float n) { float k = fract(n * 0.61 + 0.3); return k < 0.6 ? vec3(0.025, 0.02, 0.017) : k < 0.75 ? vec3(0.3, 0.29, 0.28) : k < 0.88 ? vec3(0.1, 0.06, 0.035) : vec3(0.55, 0.5, 0.45); }
`;

/**
 * Looks through a vehicle's glass: seats, whoever sits in them and the light of the windows behind them, worked out for each pixel by the way the eye looks through it.
 * Needs vCarP, the place on the vehicle, in both shaders. Hands out cabinSeen(), and cabinGlow for its lamp
 */
export const CABIN_GLSL = `
uniform vec4 cabSeats[${MOST_SEATS}]; uniform vec4 cabRoom; uniform vec2 cabHigh; uniform float cabLamp; uniform float cabNight;
${LOOKS}
float cabBall(vec3 o, vec3 d, vec3 c, vec3 r) { vec3 p = (o - c) / r, q = d / r; float a = dot(q, q), b = dot(p, q), h = b * b - a * (dot(p, p) - 1.0); if (h < 0.0) return 1e5; float t = (-b - sqrt(h)) / a; return t < 0.0 ? 1e5 : t; }
float cabBox(vec3 o, vec3 d, vec3 c, vec3 r) { vec3 a = (c - r - o) / d, b = (c + r - o) / d, n = min(a, b), f = max(a, b); float t = max(max(n.x, n.y), n.z), e = min(min(f.x, f.y), f.z); return t > e || t < 0.0 ? 1e5 : t; }
/** The way the eye looks, turned from the camera's axes to the vehicle's by how both change across the pixel. So it also works for parked cars, which are merged into the scenery */
vec3 cabRay() {
  vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), p = dFdx(vCarP), q = dFdy(vCarP), look = normalize(-vViewPosition);
  float e = dot(a, a), f = dot(a, b), g = dot(b, b), m = dot(look, a), n = dot(look, b), det = max(e * g - f * f, 1e-20);
  return normalize(p * (m * g - n * f) / det + q * (n * e - m * f) / det + normalize(cross(p, q)) * dot(look, normalize(cross(a, b))));
}
vec3 cabinSeen() {
  vec3 o = vCarP, d = cabRay();
  d += vec3(lessThan(abs(d), vec3(1e-4))) * 1e-4;
  // The far wall: out through its glass, or against its lining
  vec3 lo = vec3(-cabRoom.x, 0.3, cabRoom.y), hi = vec3(cabRoom.x, cabHigh.y, cabRoom.z), far = max((lo - o) / d, (hi - o) / d);
  float best = min(min(far.x, far.y), far.z);
  vec3 end = o + d * best;
  float through = far.y > best ? smoothstep(cabHigh.x, cabHigh.x + 0.05, end.y) * (1.0 - smoothstep(cabHigh.y - 0.14, cabHigh.y - 0.09, end.y)) : 0.0;
  if (d.z < 0.0 && far.z <= best) through *= cabRoom.w;
  vec3 seen = mix(vec3(0.035, 0.035, 0.038), mix(vec3(0.33, 0.33, 0.31), vec3(0.5, 0.56, 0.6), smoothstep(-0.05, 0.12, d.y)), through);
  for (int i = 0; i < ${MOST_SEATS}; i++) {
    vec4 s = cabSeats[i];
    if (s.w < -1.5) break;
    float t = min(cabBox(o, d, s.xyz + vec3(0.0, -0.46, -0.24), vec3(0.23, 0.36, 0.055)), cabBox(o, d, s.xyz + vec3(0.0, -0.02, -0.24), vec3(0.12, 0.09, 0.045)));
    if (t < best) { best = t; seen = vec3(0.075, 0.075, 0.08) * (0.7 + 0.6 * smoothstep(-0.8, 0.0, (o + d * t).y - s.y)); }
    if (s.w < 0.0) continue;
    vec3 c = s.xyz + vec3(0.0, -0.4, -0.03), r = vec3(0.235, 0.27, 0.14);
    t = cabBall(o, d, c, r);
    if (t < best) { best = t; vec3 n = normalize((o + d * t - c) / r); seen = cabShirt(s.w) * (0.62 + 0.38 * n.y); }
    // Arms to the wheel
    if (i == 0) for (float side = -1.0; side < 2.0; side += 2.0) {
      c = s.xyz + vec3(side * 0.2, -0.4, 0.16); r = vec3(0.05, 0.06, 0.24);
      t = cabBall(o, d, c, r);
      if (t < best) { best = t; seen = cabShirt(s.w) * 0.8; }
    }
    c = s.xyz; r = vec3(0.078, 0.118, 0.095);
    t = cabBall(o, d, c, r);
    if (t < best) {
      best = t;
      vec3 n = (o + d * t - c) / r;
      float hair = smoothstep(-0.05, 0.05, n.y * 0.75 - n.z * 0.62 - 0.22);
      seen = mix(vec3(0.44, 0.27, 0.18) * (0.75 + 0.35 * n.y), cabHair(s.w), hair);
      // A face: eyes under brows, a mouth, the shade of a nose
      if (n.z > 0.3) {
        vec2 e = vec2(abs(n.x) - 0.34, n.y - 0.08);
        float eye = 1.0 - smoothstep(0.09, 0.13, length(e * vec2(1.0, 1.5))), brow = (1.0 - smoothstep(0.03, 0.06, abs(e.y - 0.2 + e.x * 0.12))) * (1.0 - smoothstep(0.17, 0.21, abs(e.x)));
        float mouth = (1.0 - smoothstep(0.03, 0.06, abs(n.y + 0.48))) * (1.0 - smoothstep(0.2, 0.26, abs(n.x))), nose = (1.0 - smoothstep(0.06, 0.12, abs(n.x - 0.03))) * smoothstep(-0.3, -0.2, n.y) * (1.0 - smoothstep(-0.12, 0.1, n.y));
        seen = mix(seen, vec3(0.04, 0.025, 0.02), max(eye, brow * 0.85) * (1.0 - hair));
        seen *= 1.0 - 0.45 * mouth - 0.22 * nose;
      }
    }
    if (i == 0) {
      // The wheel: a ring in a leaning plane
      vec3 at = s.xyz + vec3(0.0, -0.36, 0.42), n = normalize(vec3(0.0, 0.5, -0.86));
      t = dot(at - o, n) / dot(d, n);
      if (t > 0.0 && t < best && abs(length(o + d * t - at) - 0.18) < 0.016) { best = t; seen = vec3(0.02); }
    }
  }
  return seen;
}`;

/** What the shader is told of a cabin */
export function cabinUniforms({ half, back, front, belt, roof, seats, lamp = 0, blind = false }: Cabin): Record<string, THREE.IUniform> {
  const list = Array.from({ length: MOST_SEATS }, (_, i) => { const s = seats[i]; return s ? new THREE.Vector4(s.x, s.y, s.z, s.who ?? -1) : new THREE.Vector4(0, 0, 0, -2); });
  return { cabSeats: { value: list }, cabRoom: { value: new THREE.Vector4(half, back, front, blind ? 0 : 1) }, cabHigh: { value: new THREE.Vector2(belt, roof) }, cabLamp: { value: lamp }, cabNight: nightLevel };
}

/** Puts the picture behind the glass, where cabGlass is one, and makes the glass shine */
export const CABIN_SEEN = `
      vec3 cabinGlow = vec3(0.0);
      if (cabGlass > 0.01) {
        vec3 inside = cabinSeen();
        diffuseColor.rgb = mix(diffuseColor.rgb, inside * vec3(0.72, 0.78, 0.78), cabGlass);
        cabinGlow = inside * vec3(1.0, 0.86, 0.62) * cabLamp * cabNight * cabGlass;
      }`;
export function shine(fragment: string): string {
  return fragment.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.07, cabGlass);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cabinGlow;');
}

/** For a vehicle painted by corner: whatever has the colour of glass is looked through */
export function glazed(mat: THREE.MeshStandardMaterial, cabin: Cabin): THREE.MeshStandardMaterial {
  return patch(mat.clone(), 'cabin', (shader) => {
    Object.assign(shader.uniforms, cabinUniforms(cabin));
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float pane; varying float vPane; varying vec3 vCarP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = pane; vCarP = position;');
    shader.fragmentShader = shine(shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vPane; varying vec3 vCarP;`)
      .replace('void main() {', `${CABIN_GLSL}\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat cabGlass = step(0.5, vPane);${CABIN_SEEN}`));
  });
}
