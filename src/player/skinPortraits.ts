import * as THREE from 'three';
import { createLights } from '@/core/environment';
import { Rig } from './anim/Rig';
import type { JointPose } from './anim/mirror';

const W = 128;
const H = 168;
const FOV = 30;
const RELAXED: JointPose = { frontArm: [0, 0, -76], backArm: [0, 0, 76], frontForeArm: [0, -12, 0], backForeArm: [0, 12, 0] };

/** Small standing portraits of each rider, rendered in the player's browser so no licensed image is ever stored */
export function renderPortraits(items: Array<{ id: string; root: THREE.Object3D }>): Map<string, string> {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // Makes up for the light of the sky, which a portrait has none of
  renderer.toneMappingExposure = 2.1;
  const out = new Map<string, string>();
  try {
    for (const { id, root } of items) {
      const scene = new THREE.Scene();
      createLights(scene).castShadow = false;
      scene.add(root);
      root.updateMatrixWorld(true);
      try {
        new Rig(root).applyPose(RELAXED);
      } catch (e) {
        console.warn(`[skins] no portrait for ${id}`, e);
        continue;
      }
      root.updateMatrixWorld(true);
      const head = root.getObjectByName('mixamorigHead')?.getWorldPosition(new THREE.Vector3()).y ?? 1.5;
      const h = head + 0.22;
      const dist = (h * 0.56) / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
      const cam = new THREE.PerspectiveCamera(FOV, W / H, 0.05, 50);
      cam.position.set(0.3, 0.1, 1).normalize().multiplyScalar(dist).add(new THREE.Vector3(0, h / 2, 0));
      cam.lookAt(0, h / 2, 0);
      renderer.render(scene, cam);
      out.set(id, canvas.toDataURL('image/png'));
      scene.remove(root);
    }
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return out;
}
