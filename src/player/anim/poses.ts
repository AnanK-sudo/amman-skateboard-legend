import type { JointPose } from './mirror';

// Regular stance, character rest space (faces +Z, nose side +X). Sign guide:
//   x > 0 leans forward over the toes, y > 0 turns toward the nose, z < 0 bends toward the nose.
//   frontArm: z < 0 lowers it, y < 0 swings it in front of the chest. backArm: mirror (z > 0 lowers, y > 0 in front).
//   ForeArms bend toward the chest with frontForeArm y < 0, backForeArm y > 0.

export interface BasePose {
  joints: JointPose;
  /** Metres the hips sit below standing height; the leg IK turns this into bent knees */
  hipDrop: number;
}

export const POSES = {
  idle: {
    hipDrop: 0.06,
    joints: {
      spine: [4, 12, 0], spine1: [2, 8, 0], neck: [0, 12, 0], head: [4, 58, 0],
      frontArm: [0, -12, -72], frontForeArm: [0, -18, 0],
      backArm: [0, 12, 74], backForeArm: [0, 18, 0],
    },
  },
  ride: {
    hipDrop: 0.12,
    joints: {
      hips: [6, 0, 0], spine: [10, 18, 0], spine1: [6, 10, 0], neck: [0, 14, 0], head: [-4, 58, 0],
      frontArm: [0, -24, -38], frontForeArm: [0, -24, 0],
      backArm: [0, 18, 44], backForeArm: [0, 22, 0],
    },
  },
  // The whole body is already turned 65 degrees toward travel by bodyYaw, so the spine stays nearly square
  push: {
    hipDrop: 0.2,
    joints: {
      hips: [10, 0, -4], spine: [16, 4, -4], spine1: [8, 2, 0], neck: [0, 4, 0], head: [-8, 8, 0],
      frontArm: [0, -20, -66], frontForeArm: [0, -26, 0],
      backArm: [0, 20, 66], backForeArm: [0, 26, 0],
    },
  },
  brake: {
    hipDrop: 0.18,
    joints: {
      hips: [-4, 0, 8], spine: [-6, 12, 10], spine1: [-2, 6, 0], neck: [0, 12, 0], head: [0, 60, 0],
      frontArm: [0, -46, -30], frontForeArm: [0, -30, 0],
      backArm: [0, 10, 30], backForeArm: [0, 20, 0],
    },
  },
  pop: {
    hipDrop: 0.34,
    joints: {
      hips: [14, 0, 0], spine: [24, 18, 0], spine1: [10, 6, 0], neck: [0, 10, 0], head: [10, 40, 0],
      frontArm: [0, -20, -30], frontForeArm: [0, -30, 0],
      backArm: [0, 20, 30], backForeArm: [0, 30, 0],
    },
  },
  air: {
    hipDrop: 0.3,
    joints: {
      hips: [12, 0, 0], spine: [18, 18, 0], spine1: [10, 6, 0], neck: [6, 10, 0], head: [16, 38, 0],
      frontArm: [0, -12, -14], frontForeArm: [0, -20, 0],
      backArm: [0, 12, 16], backForeArm: [0, 20, 0],
    },
  },
  land: {
    hipDrop: 0.32,
    joints: {
      hips: [14, 0, 0], spine: [22, 18, 0], spine1: [10, 8, 0], neck: [0, 12, 0], head: [6, 42, 0],
      frontArm: [0, -18, -48], frontForeArm: [0, -26, 0],
      backArm: [0, 16, 50], backForeArm: [0, 26, 0],
    },
  },
  grind: {
    hipDrop: 0.26,
    joints: {
      hips: [10, 10, 0], spine: [14, 22, 0], spine1: [8, 8, 0], neck: [4, 12, 0], head: [8, 56, 0],
      frontArm: [0, -8, -6], frontForeArm: [0, -14, 0],
      backArm: [0, 8, 8], backForeArm: [0, 14, 0],
    },
  },
  manual: {
    hipDrop: 0.16,
    joints: {
      hips: [-6, 0, 5], spine: [-4, 18, 6], spine1: [0, 8, 2], neck: [0, 12, 0], head: [6, 52, 0],
      frontArm: [0, -14, -22], frontForeArm: [0, -20, 0],
      backArm: [0, 14, 34], backForeArm: [0, 20, 0],
    },
  },
  charge: {
    hipDrop: 0.32,
    joints: {
      hips: [14, 0, 0], spine: [22, 18, 0], spine1: [10, 8, 0], neck: [0, 12, 0], head: [-6, 50, 0],
      frontArm: [0, -18, -52], frontForeArm: [0, -28, 0],
      backArm: [0, 16, 54], backForeArm: [0, 28, 0],
    },
  },
  // Walking faces the way it goes (no stance turn): upright, arms down
  walk: {
    hipDrop: 0.03,
    joints: {
      spine: [4, 0, 0], spine1: [2, 0, 0], head: [2, 0, 0],
      frontArm: [0, 0, -76], frontForeArm: [0, -12, 0],
      backArm: [0, 0, 76], backForeArm: [0, 12, 0],
    },
  },
  mount: {
    hipDrop: 0.2,
    joints: {
      hips: [10, 0, 0], spine: [14, 10, 0], spine1: [6, 4, 0], head: [6, 30, 0],
      frontArm: [0, -14, -40], frontForeArm: [0, -20, 0],
      backArm: [0, 14, 44], backForeArm: [0, 20, 0],
    },
  },
} satisfies Record<string, BasePose>;

/** Added on top of ride when carving: lean toward the toe edge (or heel edge when negative) */
export const CARVE_TOE: JointPose = {
  hips: [8, 0, 0], spine: [10, 6, 0], spine1: [4, 0, 0], head: [-6, 8, 0],
  frontArm: [0, -14, 10], backArm: [0, 14, -10],
};

/** Added on top of ride when there is nothing to do but roll: taller, arms hanging loose, chest open to the way ahead */
export const CRUISE: JointPose = {
  hips: [-4, 0, 0], spine: [-7, 4, 0], spine1: [-4, 3, 0], head: [6, -4, 0],
  frontArm: [0, 8, -24], frontForeArm: [0, 6, 0], backArm: [0, -6, 22], backForeArm: [0, -4, 0],
};
