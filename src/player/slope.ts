import * as THREE from 'three';

/** The game's gravity, as in Skater: twice real gravity for a snappier arcade feel */
export const SLOPE_GRAVITY = 9.82 * 2;
/** No pushing on slopes steeper than this: real skaters can't push up a transition either */
export const PUSH_MAX_PITCH = THREE.MathUtils.degToRad(15);
/**
 * Leaving a face steeper than this is vert air: straight up, so the rider comes back down onto it.
 * Below the 85 degree tip of a quarter pipe because the board, spanning both trucks, reads the face a little flatter there.
 */
export const VERT_PITCH = THREE.MathUtils.degToRad(70);
/** A surface bending over the top by more than this in one go throws the rider into the air */
export const LAUNCH_BEND = THREE.MathUtils.degToRad(45);

/** Speed change per second along the heading from gravity; pitch is positive climbing */
export function slopeAccel(pitch: number): number {
  return -SLOPE_GRAVITY * Math.sin(pitch);
}

/** Air velocity on leaving a surface at this pitch: horizontal along the heading, vertical up */
export function takeoffVelocity(speed: number, pitch: number): { horizontal: number; vertical: number } {
  return {
    horizontal: pitch > VERT_PITCH ? 0 : speed * Math.cos(pitch),
    vertical: speed * Math.sin(pitch),
  };
}

/** The drop height that hits as hard as this velocity does into a surface with unit normal n */
export function equivalentDrop(vx: number, vy: number, vz: number, nx: number, ny: number, nz: number): number {
  const into = -(vx * nx + vy * ny + vz * nz);
  return into > 0 ? (into * into) / (2 * SLOPE_GRAVITY) : 0;
}
