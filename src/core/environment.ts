import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass,
  BloomEffect, DepthOfFieldEffect, VignetteEffect, ChromaticAberrationEffect,
  SMAAEffect, ToneMappingEffect, ToneMappingMode, BrightnessContrastEffect, HueSaturationEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { surfaceNoise } from '@/shaders/surface';

/** Where the sun is, seen from the rider */
export const SUN_OFFSET = new THREE.Vector3(60, 58, 34);

const HORIZON = 0xf3cf9d;
const HAZE = 0xe2bd8e;

/** Late afternoon over Amman: dusty gold at the horizon, clean blue above, thin cloud, and the sun itself */
export function createSky(scene: THREE.Scene): THREE.Mesh {
  scene.fog = new THREE.FogExp2(HAZE, 0.0026);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: {
      noiseMap: { value: surfaceNoise() },
      sunDir: { value: SUN_OFFSET.clone().normalize() },
      zenith: { value: new THREE.Color(0x2f74b8) },
      middle: { value: new THREE.Color(0x8dbcd6) },
      horizon: { value: new THREE.Color(HORIZON) },
      haze: { value: new THREE.Color(HAZE) },
      cloud: { value: new THREE.Color(0xfff4e2) },
      sunColor: { value: new THREE.Color(0xffe0b0) },
      stars: { value: 0 },
      grey: { value: 0 },
    },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D noiseMap; uniform vec3 sunDir, zenith, middle, horizon, haze, cloud, sunColor; uniform float stars, grey; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0), toSun = max(dot(d, sunDir), 0.0);
        vec3 col = mix(horizon, middle, smoothstep(0.02, 0.3, h));
        col = mix(col, zenith, smoothstep(0.22, 0.85, h));
        col = mix(haze, col, smoothstep(-0.02, 0.06, d.y));
        // Stars, fixed to cells of the dome
        if (stars > 0.0) {
          vec2 s = vec2(atan(d.z, d.x) * 60.0, d.y * 95.0), id = floor(s);
          float r = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
          vec2 off = fract(s) - 0.5 - (vec2(fract(r * 91.7), fract(r * 37.3)) - 0.5) * 0.7;
          col += vec3(0.9, 0.93, 1.0) * step(0.88, r) * smoothstep(0.075, 0.0, length(off)) * smoothstep(0.08, 0.4, h) * (0.15 + 1.5 * pow(fract(r * 71.0), 3.0)) * stars;
        }
        // Cloud sheet far overhead, thinned out toward the horizon
        vec2 p = d.xz / (h + 0.12);
        float c = texture2D(noiseMap, p * vec2(0.055, 0.09)).g * 0.62 + texture2D(noiseMap, p * vec2(0.19, 0.31) + 0.3).g * 0.38;
        float cover = smoothstep(0.5, 0.82, c) * smoothstep(0.03, 0.22, h) * 0.8;
        col = mix(col, cloud * mix(0.86, 1.02, smoothstep(0.55, 0.85, c)) * (1.0 + 0.25 * pow(toSun, 6.0)), cover);
        float moon = step(0.6, stars);
        col += sunColor * sunColor * (pow(toSun, 8.0) * mix(0.22, 0.05, moon) + pow(toSun, 90.0) * mix(0.45, 0.2, moon)) + mix(sunColor * sunColor * 6.0, vec3(0.9, 0.93, 1.0) * 1.6, moon) * smoothstep(0.9988, 0.9994, toSun);
        gl_FragColor = vec4(mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))), grey), 1.0);
      }`,
  }));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  return sky;
}

/** Dust and stone walls take the blue out of the light that reaches the shade: this share of it */
const SHADE_GREY = 0.6;

/** The sky as a light: it fills the shade, and shows in steel, glass and car paint. Call refresh when the sky changes */
export class SkyLight {
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly dome = new THREE.Scene();
  private readonly grey: THREE.IUniform<number>;
  private target: THREE.WebGLRenderTarget | null = null;

  constructor(renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, sky: THREE.Mesh) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.grey = (sky.material as THREE.ShaderMaterial).uniforms.grey as THREE.IUniform<number>;
    this.dome.add(new THREE.Mesh(sky.geometry, sky.material));
  }

  refresh(): void {
    const old = this.target;
    this.grey.value = SHADE_GREY;
    this.target = this.pmrem.fromScene(this.dome, 0.02, 1, 1000);
    this.scene.environment = this.target.texture;
    this.grey.value = 0;
    old?.dispose();
  }
}

/** Half the width of the ground that has shadows, and how far it reaches ahead of the rider rather than behind */
const SHADOWS = 42, SHADOWS_AHEAD = 22;
const _ahead = new THREE.Vector3(), _spot = new THREE.Vector3(), _toLight = new THREE.Matrix4(), _zero = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

/** Keeps the shadowed ground in front of the camera. It moves in whole texels, so edges do not crawl as the rider rolls */
export function followSun(sun: THREE.DirectionalLight, offset: THREE.Vector3, focus: THREE.Vector3, camera: THREE.Camera): void {
  camera.getWorldDirection(_ahead).setY(0).normalize();
  _spot.copy(focus).addScaledVector(_ahead, SHADOWS_AHEAD);
  const texel = (SHADOWS * 2) / sun.shadow.mapSize.x;
  _toLight.lookAt(offset, _zero, _up);
  _spot.applyMatrix4(_toLight.invert());
  _spot.x = Math.round(_spot.x / texel) * texel;
  _spot.y = Math.round(_spot.y / texel) * texel;
  _spot.applyMatrix4(_toLight.invert());
  sun.target.position.copy(_spot);
  sun.position.copy(_spot).add(offset);
}

// The sky does most of the filling in; hemisphere and ambient are what the street throws back
export interface LightRig { sun: THREE.DirectionalLight; fill: THREE.DirectionalLight; hemisphere: THREE.HemisphereLight; ambient: THREE.AmbientLight }

export const createLights = (scene: THREE.Scene): THREE.DirectionalLight => createLightRig(scene).sun;

export function createLightRig(scene: THREE.Scene): LightRig {
  const dirLight = new THREE.DirectionalLight(0xffe0b0, 2.5);
  dirLight.position.copy(SUN_OFFSET);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 300;
  dirLight.shadow.camera.left = dirLight.shadow.camera.bottom = -SHADOWS;
  dirLight.shadow.camera.right = dirLight.shadow.camera.top = SHADOWS;
  dirLight.shadow.bias = -0.0002;
  // Keeps curved ramps from striping themselves
  dirLight.shadow.normalBias = 0.045;
  scene.add(dirLight);

  const fillLight = new THREE.DirectionalLight(0xc0d8ff, 0.3);
  fillLight.position.set(-30, 20, -20);
  scene.add(fillLight);

  const hemisphere = new THREE.HemisphereLight(0x9cc4ea, 0xc9a878, 0.9), ambient = new THREE.AmbientLight(0xffeedd, 0.35);
  scene.add(hemisphere, ambient, dirLight.target);
  return { sun: dirLight, fill: fillLight, hemisphere, ambient };
}

export function createComposer(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, dofTarget: THREE.Vector3,
): { composer: EffectComposer; aberration: ChromaticAberrationEffect; focusPass: EffectPass; contact: N8AOPostPass } {
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
  composer.addPass(new RenderPass(scene, camera));
  // Darkens where things meet: a ramp on the plaza, a wheel on the ground
  const contact = new N8AOPostPass(scene, camera);
  Object.assign(contact.configuration, { aoRadius: 1.1, distanceFalloff: 0.8, intensity: 2.6, halfRes: true, depthAwareUpsampling: true, transparencyAware: false, gammaCorrection: false, color: new THREE.Color(0x120c08) });
  contact.setQualityMode('Medium');
  composer.addPass(contact);
  const bloomEffect = new BloomEffect({
    luminanceThreshold: 0.82,
    luminanceSmoothing: 0.05,
    intensity: 0.8,
    mipmapBlur: true,
    radius: 0.8,
    levels: 8,
  });
  const dofEffect = new DepthOfFieldEffect(camera, {
    worldFocusDistance: 8,
    worldFocusRange: 12,
    bokehScale: 2.0,
    focalLength: 0.025,
    height: 480,
  });
  dofEffect.target = dofTarget;
  const aberration = new ChromaticAberrationEffect();
  const vignetteEffect = new VignetteEffect({ darkness: 0.35, offset: 0.3 });
  const toneMappingEffect = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  // Soft background behind the menus only: while riding, the street has to be readable
  const focusPass = new EffectPass(camera, dofEffect);
  composer.addPass(focusPass);
  composer.addPass(new EffectPass(camera, bloomEffect, toneMappingEffect, new BrightnessContrastEffect({ contrast: 0.06 }), new HueSaturationEffect({ saturation: 0.1 }), aberration, vignetteEffect));
  composer.addPass(new EffectPass(camera, new SMAAEffect()));
  return { composer, aberration, focusPass, contact };
}
