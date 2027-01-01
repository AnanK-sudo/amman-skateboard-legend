import * as CANNON from 'cannon-es';
import * as THREE from 'three';

/** Anything taller than this needs an ollie; curbs, stair steps (0.18) and bank-to-box lips roll over */
export const STEP_HEIGHT = 0.3;

const RAY = { collisionFilterGroup: 1, collisionFilterMask: 1 };

export interface WallProbe {
  radius: number;
  /** Ray heights above the feet */
  heights: number[];
  /** Ray offsets across the width, as fractions of the radius */
  sides: number[];
  /** Steep faces that still face upward (a quarter pipe near the top) are ridden, not walls */
  ridesTransitions?: boolean;
}

/** Shin height: meets the bottom of a rail's collider (Rail.ts), which fallen bodies slide under */
const SHIN = 0.4;

export const RIDER_PROBE: WallProbe = { radius: 0.3, heights: [STEP_HEIGHT + 0.02, SHIN, 0.9, 1.6], sides: [-1, -0.5, 0, 0.5, 1], ridesTransitions: true };
/** A face tilted back at least this much (its normal's up part) is a transition, not a vertical wall */
const TRANSITION_NORMAL_Y = 0.05;
export const WALKER_PROBE: WallProbe = { radius: 0.25, heights: [STEP_HEIGHT + 0.02, SHIN, 0.9, 1.5], sides: [-1, 0, 1] };
export const BOARD_PROBE: WallProbe = { radius: 0.42, heights: [0.06], sides: [-1, 0, 1] };
/** A fallen body: longer than a standing one, and it slides back down transitions rather than stopping at them */
export const BODY_PROBE: WallProbe = { radius: 0.5, heights: [STEP_HEIGHT + 0.02, 0.9], sides: [-1, -0.5, 0, 0.5, 1], ridesTransitions: true };

export function groundHit(world: CANNON.World, x: number, z: number, fromY: number): { y: number; normalY: number } | null {
  const res = new CANNON.RaycastResult();
  world.raycastClosest(new CANNON.Vec3(x, fromY, z), new CANNON.Vec3(x, -10, z), { ...RAY, skipBackfaces: true }, res);
  return res.hasHit ? { y: res.hitPointWorld.y, normalY: res.hitNormalWorld.y } : null;
}

/** Metres from the board centre to each truck */
export const TRUCK_OFFSET = 0.4;
const SIDE_OFFSET = 0.12;
/**
 * How far a truck or side ray may sit off the tangent at the centre and still be on the same surface.
 * A quarter pipe's curve sags about 0.03 m under a truck; a curb or sidewalk edge (0.12 m and up) is a step, not a slope.
 */
const SURFACE_TOL = 0.08;

/** The surface under the board: a plane through the trucks */
export interface Contact {
  /** Plane height under the board centre */
  y: number;
  /** Radians, positive when the nose is higher than the tail */
  pitch: number;
  /** Radians, positive when the rider's right side (relative to heading) is lower */
  roll: number;
  /** Unit normal of the plane */
  nx: number; ny: number; nz: number;
  /** That truck has no surface within a step of the line through the rest of the board */
  frontOff: boolean;
  backOff: boolean;
}

function groundNormalAt(world: CANNON.World, x: number, z: number, fromY: number): CANNON.Vec3 | null {
  const res = new CANNON.RaycastResult();
  world.raycastClosest(new CANNON.Vec3(x, fromY, z), new CANNON.Vec3(x, -10, z), { ...RAY, skipBackfaces: true }, res);
  return res.hasHit ? res.hitNormalWorld.clone() : null;
}

/** Reads the surface under both trucks and across the deck; null when nothing is under the centre */
export function sampleContact(world: CANNON.World, x: number, z: number, yaw: number, fromY: number): Contact | null {
  const centre = groundHit(world, x, z, fromY);
  const cn = groundNormalAt(world, x, z, fromY);
  if (!centre || !cn) return null;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  // Right of forward (fx, fz) is (-fz, fx), as in Walker
  const rx = -fz, rz = fx;
  // The slope at the centre, from its face normal
  const normalPitch = Math.atan2(-(cn.x * fx + cn.z * fz), cn.y);
  const normalRoll = Math.atan2(cn.x * rx + cn.z * rz, cn.y);
  // Trucks sit a board-length along the surface, so on a steep face they are close together on the map
  const along = TRUCK_OFFSET * Math.cos(normalPitch);
  const across = SIDE_OFFSET * Math.cos(normalRoll);
  const at = (a: number, c: number) => groundHit(world, x + fx * a + rx * c, z + fz * a + rz * c, fromY);
  const front = at(along, 0), back = at(-along, 0);
  const right = at(0, across), left = at(0, -across);

  // A truck is on when it sits on the tangent through the centre; past a lip, over an edge or a curb it is not
  const rise = TRUCK_OFFSET * Math.sin(normalPitch);
  // Measured square to the surface: a small sag reads much taller in a vertical ray on a steep face
  const alongTol = SURFACE_TOL / Math.cos(normalPitch);
  const frontOn = front !== null && Math.abs(front.y - (centre.y + rise)) <= alongTol;
  const backOn = back !== null && Math.abs(back.y - (centre.y - rise)) <= alongTol;

  let pitch: number;
  if (frontOn && backOn) pitch = Math.atan2(front!.y - back!.y, 2 * along);
  else if (frontOn) pitch = Math.atan2(front!.y - centre.y, along);
  else if (backOn) pitch = Math.atan2(centre.y - back!.y, along);
  else pitch = normalPitch;

  const tilt = SIDE_OFFSET * Math.sin(normalRoll);
  const sideOn = (h: { y: number } | null, expected: number) => h !== null && Math.abs(h.y - expected) <= SURFACE_TOL / Math.cos(normalRoll);
  const roll = sideOn(left, centre.y + tilt) && sideOn(right, centre.y - tilt)
    ? Math.atan2(left!.y - right!.y, 2 * across)
    : normalRoll;

  // Plane height under the centre: the chord between the trucks (above a concave curve), never below the surface
  const y = frontOn && backOn ? Math.max(centre.y, (front!.y + back!.y) / 2) : centre.y;

  // Normal = side tangent x heading tangent
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const tx = fx * cp, ty = sp, tz = fz * cp;
  const sx = rx * cr, sy = -sr, sz = rz * cr;
  let nx = sy * tz - sz * ty, ny = sz * tx - sx * tz, nz = sx * ty - sy * tx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len; ny /= len; nz /= len;

  return { y, pitch, roll, nx, ny, nz, frontOff: !frontOn, backOff: !backOn };
}

/**
 * The surface under something lying or rolling on the ground. A flat top more than a step up is a rail or a ledge
 * over it, not its ground, unless nothing lies below. fromY is where the first look down starts.
 */
export function contactUnder(world: CANNON.World, x: number, y: number, z: number, yaw: number, fromY: number): Contact | null {
  const c = sampleContact(world, x, z, yaw, fromY);
  if (c && c.ny > 0.95 && c.y - y > STEP_HEIGHT) return sampleContact(world, x, z, yaw, y + STEP_HEIGHT) ?? c;
  return c;
}

/** Distance from one point to the first solid surface on the way to another, or null when the way is clear */
export function firstHit(world: CANNON.World, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): number | null {
  const res = new CANNON.RaycastResult();
  world.raycastClosest(new CANNON.Vec3(from.x, from.y, from.z), new CANNON.Vec3(to.x, to.y, to.z), { ...RAY, skipBackfaces: true }, res);
  return res.hasHit ? res.distance : null;
}

/** The first upright face on the way from one point to another; slopes and ceilings are not walls */
export function wallToward(world: CANNON.World, from: THREE.Vector3, to: THREE.Vector3): { at: THREE.Vector3; normal: THREE.Vector3 } | null {
  const res = new CANNON.RaycastResult();
  world.raycastClosest(new CANNON.Vec3(from.x, from.y, from.z), new CANNON.Vec3(to.x, to.y, to.z), { ...RAY, skipBackfaces: true }, res);
  const { hitPointWorld: p, hitNormalWorld: n } = res;
  return res.hasHit && Math.abs(n.y) < 0.5 ? { at: new THREE.Vector3(p.x, p.y, p.z), normal: new THREE.Vector3(n.x, n.y, n.z) } : null;
}

/** Lamp posts, poles and trunks: half as wide as this or less, either way */
const THIN = 0.3;
const isThin = (s: CANNON.Shape | null): boolean => (s instanceof CANNON.Box ? Math.max(s.halfExtents.x, s.halfExtents.z) <= THIN && s.halfExtents.y > 1 : s instanceof CANNON.Cylinder && s.radiusTop <= THIN && s.height > 2);

/** Metres to the first thing a camera cannot see past, or null. A pole is no reason to move: it hides nothing for longer than a blink */
export function sightHit(world: CANNON.World, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): number | null {
  const a = new CANNON.Vec3(from.x, from.y, from.z), b = new CANNON.Vec3(to.x, to.y, to.z), long = a.distanceTo(b), way = b.vsub(a).scale(1 / Math.max(long, 1e-6));
  for (let gone = 0, i = 0; gone < long && i < 4; i++) {
    const res = new CANNON.RaycastResult();
    world.raycastClosest(a.addScaledVector(gone, way), b, { ...RAY, skipBackfaces: true }, res);
    if (!res.hasHit) return null;
    if (!isThin(res.shape)) return gone + res.distance;
    gone += res.distance + 0.05;
  }
  return null;
}

export function groundBelow(world: CANNON.World, x: number, z: number, fromY: number): number | null {
  return groundHit(world, x, z, fromY)?.y ?? null;
}

/** A face is only a wall if its top stands more than a step above the ground in front of it (e.g. a bank meeting a box) */
function isStepUp(world: CANNON.World, hit: CANNON.Vec3, normal: CANNON.Vec3): boolean {
  const top = groundBelow(world, hit.x - normal.x * 0.02, hit.z - normal.z * 0.02, hit.y + STEP_HEIGHT + 0.05);
  // Probe started inside the obstacle, so its top is higher than a step
  if (top === null || top < hit.y) return false;
  const front = groundBelow(world, hit.x + normal.x * 0.05, hit.z + normal.z * 0.05, hit.y);
  return top - (front ?? 0) <= STEP_HEIGHT;
}

/** Nearest near-vertical surface the body would run into, from a fan of rays across its width and height */
export function findWall(
  world: CANNON.World, x: number, feetY: number, z: number, dx: number, dz: number, probe: WallProbe,
): CANNON.Vec3 | null {
  const moveDist = Math.hypot(dx, dz);
  if (moveDist < 0.001) return null;
  const nx = dx / moveDist, nz = dz / moveDist;
  const reach = probe.radius + moveDist + 0.05;

  let nearest = Infinity;
  let normal: CANNON.Vec3 | null = null;
  const res = new CANNON.RaycastResult();
  for (const h of probe.heights) {
    for (const side of probe.sides) {
      const from = new CANNON.Vec3(x - nz * side * probe.radius, feetY + h, z + nx * side * probe.radius);
      const to = new CANNON.Vec3(from.x + nx * reach, from.y, from.z + nz * reach);
      res.reset();
      world.raycastClosest(from, to, { ...RAY, skipBackfaces: false }, res);
      // Slopes (ramps, quarter pipes) are ridden, not blocked
      if (!res.hasHit || Math.abs(res.hitNormalWorld.y) > 0.5) continue;
      if (probe.ridesTransitions && res.hitNormalWorld.y > TRANSITION_NORMAL_Y) continue;
      if (res.hitNormalWorld.x * nx + res.hitNormalWorld.z * nz >= 0) continue; // exit face of something we're already leaving
      if (isStepUp(world, res.hitPointWorld, res.hitNormalWorld)) continue;
      if (res.distance < nearest) {
        nearest = res.distance;
        normal = res.hitNormalWorld.clone();
      }
    }
  }
  return nearest < probe.radius + moveDist ? normal : null;
}

/** Slides horizontal movement along any walls in the way; a second pass catches corners */
export function resolveWalls(
  world: CANNON.World, x: number, feetY: number, z: number, dx: number, dz: number, probe: WallProbe,
): [number, number] {
  for (let pass = 0; pass < 2; pass++) {
    const n = findWall(world, x, feetY, z, dx, dz, probe);
    if (!n) return [dx, dz];
    const dot = dx * n.x + dz * n.z;
    dx -= dot * n.x;
    dz -= dot * n.z;
  }
  return findWall(world, x, feetY, z, dx, dz, probe) ? [0, 0] : [dx, dz];
}
