import type { JointPose } from '../anim/mirror';

/**
 * Tricks on the coping. The rider heads into the deck and the board stops on the pipe, held with a needle, until
 * they drop back in. Names and scores are in the catalog; this is where the board and the body are.
 */
export interface StallDef {
  /** Turns of board and rider from heading straight into the deck: 0.25 along the coping, 0.5 nose back over the ramp */
  yaw: number;
  /** Radians, nose up */
  pitch: number;
  /** Radians, toe edge down */
  roll: number;
  /** Metres from the coping to the middle of the board, toward the nose */
  slide: number;
  /** Metres the board is raised, so that what touches the coping does and nothing goes through the deck */
  lift: number;
  /** Metres the hips stay behind the middle of the board, toward the tail; less than 0 toward the nose */
  hips: number;
  hipDrop: number;
  /** Rolls back in backward, without turning round */
  fakie?: boolean;
  joints: JointPose;
}

const ARMS_WIDE: JointPose = { frontArm: [0, 0, 8], backArm: [0, 0, -10] };

export const STALLS: Record<string, StallDef> = {
  // Both trucks on the pipe
  axle_stall: { yaw: 0.25, pitch: 0, roll: 0, slide: 0, lift: 0, hips: 0, hipDrop: 0.2, joints: { spine: [8, 0, 0], ...ARMS_WIDE, head: [14, -10, 0] } },
  // Front wheels over and down on the deck, back foot ready to lift them out again
  rock_to_fakie: { yaw: 0, pitch: 0.2, roll: 0, slide: 0.06, lift: -0.06, hips: 0.1, hipDrop: 0.2, fakie: true, joints: { hips: [0, 0, 6], spine: [6, 0, 10], frontArm: [0, -10, 0], backArm: [0, 10, -20], head: [10, 0, 0] } },
  // Standing on the tail with the board out over the ramp
  tail_stall: { yaw: 0.5, pitch: 0.42, roll: 0, slide: 0.36, lift: 0.1, hips: 0.26, hipDrop: 0.16, joints: { hips: [0, 0, 4], spine: [10, 0, 6], ...ARMS_WIDE, head: [18, 6, 0] } },
  // On the nose, tail in the air behind
  nose_stall: { yaw: 0, pitch: -0.46, roll: 0, slide: -0.34, lift: 0.1, hips: -0.22, hipDrop: 0.2, fakie: true, joints: { hips: [6, 0, -4], spine: [16, 0, -8], ...ARMS_WIDE, head: [18, 0, 0] } },
  // Back truck on the pipe, front one dipped down the ramp
  smith_stall: { yaw: 0.29, pitch: -0.2, roll: 0.24, slide: 0.18, lift: -0.02, hips: 0.12, hipDrop: 0.26, joints: { hips: [6, 0, 6], spine: [12, 10, 8], frontArm: [0, -20, 4], backArm: [0, 10, -18], head: [14, 0, 0] } },
  // The same truck, with the front one over the deck
  feeble_stall: { yaw: 0.19, pitch: 0.04, roll: -0.1, slide: 0.18, lift: 0.01, hips: 0.12, hipDrop: 0.22, joints: { hips: [0, 0, 5], spine: [6, -8, 8], frontArm: [0, -10, 14], backArm: [0, 10, -6], head: [12, -14, 0] } },
  // Turned all the way round in the air and dropped on the middle of the board
  disaster: { yaw: 0.5, pitch: -0.2, roll: 0, slide: 0.05, lift: -0.06, hips: 0.02, hipDrop: 0.34, joints: { hips: [8, 0, 0], spine: [20, 6, -4], ...ARMS_WIDE, head: [16, 10, 0] } },
  // Back wheels on the deck, tail against the pipe, nose at the sky
  blunt_to_fakie: { yaw: 0, pitch: 1.02, roll: 0, slide: 0.15, lift: 0.17, hips: 0.24, hipDrop: 0.3, fakie: true, joints: { hips: [8, 0, 0], spine: [16, 0, -10], frontArm: [0, -20, 8], backArm: [0, 20, -12], head: [16, 0, 0] } },
  // The back truck alone
  pivot_to_fakie: { yaw: 0, pitch: 0.34, roll: 0, slide: 0.18, lift: 0.06, hips: 0.16, hipDrop: 0.24, fakie: true, joints: { hips: [0, 0, 8], spine: [8, 10, 8], ...ARMS_WIDE, head: [12, 0, 0] } },
};

export const isStall = (id: string | null): id is string => id !== null && id in STALLS;
