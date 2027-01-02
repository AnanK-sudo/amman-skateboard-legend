import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass,
  BloomEffect, DepthOfFieldEffect, VignetteEffect, ChromaticAberrationEffect,
  SMAAEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { FinishEffect, GradeEffect } from '@/effects/GradeEffect';
import { CLOUDS, type CloudDome } from '@/shaders/clouds';

/** Where the sun is, seen from the rider */
export const SUN_OFFSET = new THREE.Vector3(60, 58, 34);

const HORIZON = 0xf3cf9d;
const HAZE = 0xe2bd8e;

/** Late afternoon over Amman: dusty gold at the horizon, clean blue above, clouds, and the sun itself */
export function createSky(scene: THREE.Scene, clouds: CloudDome): THREE.Mesh {
  scene.fog = new THREE.FogExp2(HAZE, 0.0026);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: {
      ...clouds.uniforms,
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
      ${CLOUDS}
      uniform vec3 sunDir, zenith, middle, horizon, haze, cloud, sunColor; uniform float stars, grey; varying vec3 vDir;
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
        float moon = step(0.6, stars);
        col += sunColor * sunColor * (pow(toSun, 8.0) * mix(0.22, 0.05, moon) + pow(toSun, 90.0) * mix(0.45, 0.2, moon)) + mix(sunColor * sunColor * 6.0, vec3(0.9, 0.93, 1.0) * 1.6, moon) * smoothstep(0.9988, 0.9994, toSun);
        col = overcast(col, d, mix(sunColor * sunColor, vec3(1.0), (1.0 - moon) * smoothstep(0.35, 0.75, sunColor.b)) * mix(1.25, 0.16, moon), mix(mix(cloud, middle, 0.6), zenith * 1.5 + 0.12, 0.4 * (1.0 - moon)) * mix(0.55, 0.8, moon));
        gl_FragColor = vec4(mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))), grey), 1.0);
      }`,
  }));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  return sky;
}

/** Dust and stone walls take the blue out of the light that reaches the shade: this share of it */
const SHADE_GREY = 0.45;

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

/** Things on this layer are in the shadow map of the whole town: what never moves */
export const STANDS = 1;
/** The town, and the tops of its towers, with room round it for what casts a shadow into it */
const TOWN = new THREE.Box3(new THREE.Vector3(-262, -6, -205), new THREE.Vector3(232, 62, 196));

/** The shadows of everything that stands still, all over town, in one map drawn only when the light changes. See shadeTheTown */
export class CityShadow {
  constructor(private readonly holder: THREE.DirectionalLight, private readonly renderer: THREE.WebGLRenderer, size: number) {
    const { shadow } = holder, eye = shadow.camera;
    holder.castShadow = true;
    shadow.autoUpdate = false;
    shadow.mapSize.set(size, size);
    shadow.bias = -0.0004;
    shadow.normalBias = 0.16;
    eye.layers.set(STANDS);
    // Seen from the sun, not from the light it hangs on
    shadow.updateMatrices = () => {
      eye.updateMatrixWorld();
      // Plain three from here on, which keeps the matrix the materials read
      (shadow as unknown as { _updateMatrix(c: THREE.Camera, m: THREE.Matrix4, f: THREE.Frustum): void })._updateMatrix(eye, shadow.matrix, shadow.getFrustum());
    };
  }

  /** The sun has moved, or the town was built. offset: where the sun is, seen from the ground */
  refresh(offset: THREE.Vector3): void {
    const { shadow } = this.holder, eye = shadow.camera, corner = new THREE.Vector3(), seen = new THREE.Box3();
    TOWN.getCenter(eye.position).addScaledVector(_spot.copy(offset).normalize(), 400);
    eye.lookAt(TOWN.getCenter(corner));
    eye.updateMatrixWorld();
    for (let i = 0; i < 8; i++) seen.expandByPoint(corner.set(i & 1 ? TOWN.max.x : TOWN.min.x, i & 2 ? TOWN.max.y : TOWN.min.y, i & 4 ? TOWN.max.z : TOWN.min.z).applyMatrix4(eye.matrixWorldInverse));
    Object.assign(eye, { left: seen.min.x, right: seen.max.x, bottom: seen.min.y, top: seen.max.y, near: -seen.max.z - 1, far: -seen.min.z + 1 });
    eye.updateProjectionMatrix();
    shadow.needsUpdate = true;
    this.renderer.shadowMap.needsUpdate = true;
  }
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
): { composer: EffectComposer; aberration: ChromaticAberrationEffect; focusPass: EffectPass; contact: N8AOPostPass; grade: GradeEffect; finish: EffectPass } {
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
  const aberration = new ChromaticAberrationEffect({ offset: new THREE.Vector2(), radialModulation: true, modulationOffset: 0.2 });
  const vignetteEffect = new VignetteEffect({ darkness: 0.35, offset: 0.3 });
  const grade = new GradeEffect();
  // Soft background behind the menus only: while riding, the street has to be readable
  const focusPass = new EffectPass(camera, dofEffect);
  composer.addPass(focusPass);
  composer.addPass(new EffectPass(camera, bloomEffect, grade, aberration, vignetteEffect));
  composer.addPass(new EffectPass(camera, new SMAAEffect()));
  const finish = new EffectPass(camera, new FinishEffect());
  composer.addPass(finish);
  return { composer, aberration, focusPass, contact, grade, finish };
}
