import type { PerspectiveCamera } from 'three';

/** Radians the view tips and metres it moves, at a shake of 1 */
const TURN = 0.1;
const MOVE = 0.16;
const DECAY = 7;

/** Smooth back and forth between -1 and 1 that does not repeat in the time a shake lasts */
const sway = (t: number, a: number, b: number, phase: number): number => 0.6 * Math.sin(t * a + phase) + 0.4 * Math.sin(t * b + phase * 2.3);

/** A knock to the camera: it sways and settles along one smooth line, the same at any frame rate */
export class CameraShake {
  private intensity = 0;
  private time = 0;
  private phase = 0;

  trigger(amount: number): void {
    if (this.intensity < 0.001) { this.time = 0; this.phase = Math.random() * 6; }
    this.intensity = Math.max(this.intensity, amount);
  }

  /** After the camera is placed for this frame. strength: the player's setting, 0 for none */
  apply(delta: number, camera: PerspectiveCamera, strength: number): void {
    if (this.intensity < 0.001) { this.intensity = 0; return; }
    this.time += delta;
    this.intensity *= Math.exp(-DECAY * delta);
    const i = this.intensity * strength, t = this.time, p = this.phase;
    if (i === 0) return;
    camera.translateX(MOVE * i * sway(t, 47, 71, p));
    camera.translateY(MOVE * i * sway(t, 53, 83, p + 2));
    camera.rotateX(TURN * 0.5 * i * sway(t, 51, 79, p + 1));
    camera.rotateZ(TURN * i * sway(t, 43, 67, p + 4));
  }
}
