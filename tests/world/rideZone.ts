import * as THREE from 'three';
import type * as CANNON from 'cannon-es';
import { PhysicsWorld } from '@/core/PhysicsWorld';
import type { Zone } from '@/world/ZoneBase';
import { SkatePark } from '@/world/zones/SkatePark';
import { StreetSpot } from '@/world/zones/StreetSpot';
import { OldAmman } from '@/world/zones/OldAmman';
import { TheWadi } from '@/world/zones/TheWadi';
import { Connectors } from '@/world/zones/Connectors';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { CATALOG } from '@/world/assets/catalog.gen';
import { kindOf } from '@/world/assets/kinds';
import { placeAll } from '@/world/assets/place';
import { Skater, type SkaterInput } from '@/player/Skater';
import { GrindDetector } from '@/player/GrindDetector';
import { mergeGrindPaths, type GrindPath } from '@/player/grindMerge';
import { judgeLanding, judgeWallHit } from '@/player/LandingJudge';

const DT = 1 / 60;
const INPUT: SkaterInput = { flipHeld: null, forward: true, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
export const ZONE_BUILDERS: Record<string, () => Zone> = { skate_park: () => new SkatePark(), street: () => new StreetSpot(), old_amman: () => new OldAmman(), wadi: () => new TheWadi() };

interface Built { world: CANNON.World; lines: GrindPath[] }
const built = new Map<string, Built>();

/** The zone as it is ridden, props included: a stand-in for each model, with its catalog bounds as the collider */
export function builtZone(id: string): Built {
  const hit = built.get(id);
  if (hit) return hit;
  const physics = new PhysicsWorld(), scene = new THREE.Scene(), zone = (ZONE_BUILDERS[id] ?? (() => new Connectors()))();
  zone.load(scene, physics.world);
  const size = (prop: string) => kindOf(prop).footprint ?? CATALOG[prop].size;
  placeAll(new ZoneContext(scene, physics.world, {
    instance: (prop) => (CATALOG[prop] ? new THREE.Group() : null),
    colliderOf: (prop) => ({ center: [0, size(prop)[1] / 2, 0], size: size(prop) }),
  }), zone.layout!.placements);
  physics.refresh();
  const paths: GrindPath[] = [];
  scene.traverse((o) => { if (o.userData.grindPath) paths.push(o.userData.grindPath as GrindPath); });
  const out = { world: physics.world, lines: mergeGrindPaths(paths) };
  built.set(id, out);
  return out;
}

/** A straight run in a zone's own coordinates: W held all the way */
export interface Line {
  x: number; z: number; yaw: number;
  /** Height the run starts at, for one up on a deck */
  y?: number;
  /** Metres along it where Space, held from the start, is let go. Left out: no jump */
  pop?: number;
  /** F held from this many metres on: a rail, a coping or a wall */
  hold?: number;
}

/** Rides it with the real rider for some seconds, until each says stop. False when it ends in a bail first */
export function rideLine(zone: string, line: Line, each: (s: Skater) => boolean, seconds = 6): boolean {
  const { world, lines } = builtZone(zone);
  const skater = new Skater(world, { x: line.x, y: (line.y ?? 0) + 0.9, z: line.z }), grinds = new GrindDetector();
  for (const grindPath of lines) grinds.register({ grindPath });
  skater.reset({ x: line.x, y: line.y ?? 0, z: line.z }, line.yaw);
  try {
    for (let t = 0; t < seconds; t += DT) {
      const gone = Math.hypot(skater.feet.x - line.x, skater.feet.z - line.z), hold = line.hold !== undefined && gone >= line.hold;
      skater.update(DT, { ...INPUT, ollieHeld: line.pop !== undefined && gone < line.pop && !skater.isAirborne, wallHeld: hold });
      const was = grinds.isGrinding;
      if (was && skater.grindType === null) grinds.release();
      const at = grinds.update(skater.feet, hold, DT, { yaw: skater.yaw, speed: skater.speed, ready: skater.readyToGrind });
      if (at && was) skater.rideRail(at.position, at.yaw);
      else if (at) skater.startGrind('fifty_fifty', at);
      else if (skater.grindType !== null) skater.leaveRail();
      const wall = skater.consumeWallHit(), landing = skater.consumeLanding();
      if (wall && judgeWallHit(wall.before, wall.after)) return false;
      if (landing && !judgeLanding(landing.snapshot).clean) return false;
      if (skater.consumeGrindFail()) return false;
      if (landing) skater.landClean(landing.halfTurns);
      if (each(skater)) return true;
    }
    return true;
  } finally { world.removeBody(skater.body); }
}
