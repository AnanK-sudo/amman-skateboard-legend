import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass,
  BloomEffect, DepthOfFieldEffect, VignetteEffect, ChromaticAberrationEffect,
  SMAAEffect, ToneMappingEffect, ToneMappingMode,
} from 'postprocessing';

// Fog color matches sky horizon -- warm golden Amman dust haze
/** Where the sun is, seen from the rider */
export const SUN_OFFSET = new THREE.Vector3(60, 80, 30);

export function createSky(scene: THREE.Scene): THREE.Mesh {
  scene.fog = new THREE.FogExp2(0xd4a060, 0.003);
  const skyGeo = new THREE.SphereGeometry(450, 32, 16);
  const skyPos = skyGeo.attributes.position;
  const skyColors: number[] = [];
  const zenith = new THREE.Color(0x1a5fa8);
  const horizon = new THREE.Color(0xe8a850);
  const ground = new THREE.Color(0x8a7060);
  for (let i = 0; i < skyPos.count; i++) {
    const t = skyPos.getY(i) / 450;
    const col = t >= 0 ? zenith.clone().lerp(horizon, 1 - t) : horizon.clone().lerp(ground, -t);
    skyColors.push(col.r, col.g, col.b);
  }
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(skyColors, 3));
  // No fog on the dome so the horizon line stays clean
  const sky = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  scene.add(sky);
  return sky;
}

// Toon shading reads only from scene lights, so hemisphere and ambient are bumped to stand in for an HDRI
export function createLights(scene: THREE.Scene): THREE.DirectionalLight {
  const dirLight = new THREE.DirectionalLight(0xfff5d0, 1.8);
  dirLight.position.copy(SUN_OFFSET);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 300;
  dirLight.shadow.camera.left = -60;
  dirLight.shadow.camera.right = 60;
  dirLight.shadow.camera.top = 60;
  dirLight.shadow.camera.bottom = -60;
  dirLight.shadow.bias = -0.0003;
  scene.add(dirLight);

  const fillLight = new THREE.DirectionalLight(0xc0d8ff, 0.3);
  fillLight.position.set(-30, 20, -20);
  scene.add(fillLight);

  scene.add(new THREE.HemisphereLight(0x5a9bcc, 0xc4a870, 0.55));
  scene.add(new THREE.AmbientLight(0xfff0d0, 0.3));
  scene.add(dirLight.target);
  return dirLight;
}

export function createComposer(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, dofTarget: THREE.Vector3,
): { composer: EffectComposer; aberration: ChromaticAberrationEffect; focusPass: EffectPass } {
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
  composer.addPass(new RenderPass(scene, camera));
  const bloomEffect = new BloomEffect({
    luminanceThreshold: 0.82,
    luminanceSmoothing: 0.05,
    intensity: 1.4,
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
  const vignetteEffect = new VignetteEffect({ darkness: 0.55, offset: 0.3 });
  const toneMappingEffect = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  // Soft background behind the menus only: while riding, the street has to be readable
  const focusPass = new EffectPass(camera, dofEffect);
  composer.addPass(focusPass);
  composer.addPass(new EffectPass(camera, bloomEffect, toneMappingEffect, aberration, vignetteEffect));
  composer.addPass(new EffectPass(camera, new SMAAEffect()));
  return { composer, aberration, focusPass };
}
