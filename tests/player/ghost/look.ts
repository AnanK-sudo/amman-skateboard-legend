import * as THREE from 'three';
import type { SkaterAnimState } from '@/player/SkaterModel';

export const ORIGIN = { x: 150, y: 0, z: -7.5 };

export function look(over: Partial<SkaterAnimState> = {}): SkaterAnimState {
  return {
    mode: 'riding', feet: new THREE.Vector3(ORIGIN.x, 0, ORIGIN.z), yaw: 0, speed: 5, maxSpeed: 15, isGrounded: true, shock: 0,
    trick: 'none', trickProgress: 0, pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0.6 },
    turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, airTuck: 0, manualBalance: null, grindBalance: null, spinAngle: 0, fakie: false,
    slopePitch: 0, slopeRoll: 0, bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
    board: { position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, wheelsUp: false, speed: 0 },
    ...over,
  };
}

/** Repeatable noise, 0 to 1 */
export function noise(seed = 1): () => number {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

const FLIPS = ['kickflip', 'heelflip', 'tre_flip', 'indy', 'melon', 'backflip'];

/** The rider `t` seconds into a busy made-up run: pushes, carves, pumps, a trick every other second, grinds, a bail with the walk back */
export function busyRun(): (t: number, dt: number) => SkaterAnimState {
  const r = noise(7), p = { x: ORIGIN.x, z: ORIGIN.z };
  let yaw = 0, walk = 0;
  return (t, dt) => {
    const part = t % 20, second = Math.floor(t / 2);
    yaw += (Math.sin(t * 0.7) + r() * 0.4) * dt * 2;
    const speed = 8 + 5 * Math.sin(t * 0.9) + r() * 0.3;
    p.x += Math.sin(yaw) * speed * dt;
    p.z += Math.cos(yaw) * speed * dt;
    const feet = new THREE.Vector3(p.x, 0, p.z);
    if (part > 16) {
      walk += dt * 7;
      const board = { position: new THREE.Vector3(p.x + 2, 0, p.z + Math.sin(t) * 2), yaw: t * 3, pitch: 0, roll: 0, wheelsUp: false, speed: 2 };
      if (part < 18) return look({ mode: 'bailing', feet, yaw, bail: { fall: 'backSlide', side: -1, fallT: Math.min((part - 16) / 1.4, 1), getupT: part < 17.4 ? null : (part - 17.4) / 0.6 }, board });
      return look({ mode: 'walking', feet, yaw, walkSpeed: 1.8 + r() * 0.05, stridePhase: walk, board });
    }
    const air = (t % 2) / 0.9;
    if (air < 1) {
      feet.y = 6 * air * (1 - air);
      return look({ feet, yaw, speed, isGrounded: false, trick: FLIPS[second % FLIPS.length], trickProgress: air, spinAngle: air * Math.PI, airTuck: 0.7, slopePitch: 1.2 - 2.4 * air });
    }
    if (part > 12) return look({ feet, yaw, speed, grinding: true, grindType: second % 2 ? 'fifty_fifty' : 'nosegrind', grindBalance: Math.sin(t * 2.3) });
    return look({ feet, yaw, speed, turn: Math.sign(Math.sin(t)), pushState: { phase: 'contact', phaseT: 0, contactTravel: (t * 4) % 0.8, stride: 0.8 }, slopePitch: 0.3 * Math.sin(t * 3), slopeRoll: 0.2 * Math.cos(t * 2), crouch: t % 1 });
  };
}
