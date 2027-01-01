// The rider without springs (left) and with them (right), through the same ride: ollie with a half turn, hard landing, carve.
// /pose-lab.html?s=weight, or &still=1 and call window.weightAt(seconds) going forward to film it
import * as THREE from 'three';
import type { SkaterModel, SkaterAnimState } from '@/player/SkaterModel';

const FPS = 60, GRAVITY = 19.64;
/** Seconds of the whole ride */
export const WEIGHT_LENGTH = 4.6;

/** What the rider is doing at a moment: an ollie with a half turn, a hop that lands hard, then a hard carve */
function at(t: number, base: SkaterAnimState): SkaterAnimState {
  const st: SkaterAnimState = { ...base, feet: new THREE.Vector3(), speed: 8 };
  const fly = (from: number, rise: number, h0: number): number => h0 + rise * (t - from) - (GRAVITY / 2) * (t - from) ** 2;
  const shock = (from: number, hard: number): number => (t >= from ? Math.max(0, hard - (t - from) * 4) : 0);
  if (t > 0.5 && t < 0.9) st.crouch = (t - 0.5) / 0.4;
  if (t >= 0.9 && t < 1.66) Object.assign(st, { isGrounded: false, trick: 'ollie', trickProgress: Math.min((t - 0.9) / 0.5, 1), spinAngle: Math.PI * Math.min((t - 0.9) / 0.6, 1) });
  if (t >= 0.9 && t < 1.66) st.feet.y = Math.max(0, fly(0.9, 7.46, 0));
  if (t >= 1.66) st.yaw = Math.PI;
  if (t >= 2.3 && t < 3.0) { st.isGrounded = false; st.feet.y = Math.max(0, fly(2.3, 7, 0)); }
  st.shock = Math.max(shock(1.66, 0.6), shock(3.0, 0.9));
  if (t >= 3.5 && t < 4.1) { st.turn = 1; st.yaw = Math.PI + (t - 3.5) * 2.2; }
  if (t >= 4.1) st.yaw = Math.PI + 1.32;
  return st;
}

/** Each rider has a scene of their own, so that one camera can look at either */
export function weightStrip(renderer: THREE.WebGLRenderer, riders: { scene: THREE.Scene; model: SkaterModel }[], base: SkaterAnimState, still: boolean): void {
  riders[0].model.stiff = true;
  const cam = new THREE.PerspectiveCamera(32, innerWidth / 2 / innerHeight, 0.05, 50);
  cam.position.set(-4.3, 1.9, 2.6);
  cam.lookAt(0, 1.45, 0);
  for (let i = 0; i < 60; i++) riders.forEach(({ model }) => model.update(1 / FPS, at(0, base)));
  let frame = 0;
  const show = (seconds: number): void => {
    for (; frame < Math.round(seconds * FPS); frame++) riders.forEach(({ model }) => model.update(1 / FPS, at(frame / FPS, base)));
    riders.forEach(({ scene }, i) => {
      renderer.setViewport((i * innerWidth) / 2, 0, innerWidth / 2, innerHeight);
      renderer.setScissor((i * innerWidth) / 2, 0, innerWidth / 2, innerHeight);
      renderer.render(scene, cam);
    });
  };
  (window as unknown as { weightAt: (s: number) => void }).weightAt = show;
  show(0);
  if (still) return;
  const start = performance.now();
  const play = (): void => {
    const t = ((performance.now() - start) / 1000) % WEIGHT_LENGTH;
    if (t * FPS < frame - 2) frame = 0;
    show(t);
    requestAnimationFrame(play);
  };
  play();
}
