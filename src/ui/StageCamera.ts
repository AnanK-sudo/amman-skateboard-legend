import * as THREE from 'three';

export type Stage = 'title' | 'rider';

const SHOT: Record<Stage, { distance: number; height: number; look: number; fov: number; turn: number; swing: number }> = {
  title: { distance: 4.6, height: 0.75, look: 1.05, fov: 45, turn: 0.1, swing: 0.75 },
  rider: { distance: 3.5, height: 1.15, look: 0.95, fov: 40, turn: 0.25, swing: 0.55 },
};

const _look = new THREE.Vector3();

/** Camera behind the menus: it drifts in front of the standing rider, who stays in the part the panel leaves free */
export class StageCamera {
  private time = 0;
  /** Follows a jump from behind, so the rider is seen to rise */
  private floor = 0;
  occluder: ((from: THREE.Vector3, to: THREE.Vector3) => number | null) | null = null;

  /** panel: pixels covered on the left */
  update(dt: number, cam: THREE.PerspectiveCamera, stage: Stage, feet: THREE.Vector3, yaw: number, panel: number): void {
    this.time += dt;
    const s = SHOT[stage], a = yaw + 0.5 + Math.sin(this.time * s.turn) * s.swing;
    this.floor += (feet.y - this.floor) * (Math.abs(feet.y - this.floor) > 2 ? 1 : Math.min(1, dt * 2.2));
    cam.fov = s.fov;
    _look.set(feet.x, this.floor + s.look, feet.z);
    cam.position.set(feet.x + Math.sin(a) * s.distance, this.floor + s.height, feet.z + Math.cos(a) * s.distance);
    const hit = this.occluder?.(_look, cam.position) ?? null;
    if (hit !== null) cam.position.lerp(_look, 1 - Math.max(0.35, (hit - 0.25) / s.distance));
    cam.lookAt(_look);
    const w = window.innerWidth, h = window.innerHeight;
    const shift = panel < w * 0.75 ? panel / 2 : 0;
    cam.setViewOffset(w, h, -shift, 0, w, h);
  }

  /** Back to the game's own picture */
  release(cam: THREE.PerspectiveCamera): void { cam.clearViewOffset(); }
}
