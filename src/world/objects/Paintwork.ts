import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAMPS } from '@/shaders/GraffitiMaterial';

const DUST = 0xa8957c;

// Both sides are drawn for thin sheet metal. Only the far side casts, or the paint shades itself in stripes
const material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: RAMPS.r3, side: THREE.DoubleSide, shadowSide: THREE.BackSide });

type Point = [z: number, y: number];

/** Builds a vehicle out of simple solids, coloured by vertex, into one mesh. It faces +Z, its right side is -X */
export class Paintwork {
  private readonly parts: THREE.BufferGeometry[] = [];

  /** Road dust climbs dusty paint from dustLow, where it is thickest, to dustHigh */
  constructor(private readonly dustLow: number, private readonly dustHigh: number, private readonly dustiness = 0.55) {}

  readonly add = (geo: THREE.BufferGeometry, color: number, dusty = false): void => {
    const flat = geo.index ? geo.toNonIndexed() : geo;
    flat.deleteAttribute('uv');
    flat.computeVertexNormals();
    const pos = flat.attributes.position, colors = new Float32Array(pos.count * 3);
    const paint = new THREE.Color(color), dust = new THREE.Color(DUST), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      c.copy(paint);
      if (dusty) c.lerp(dust, this.dustiness * THREE.MathUtils.clamp((this.dustHigh - pos.getY(i)) / (this.dustHigh - this.dustLow), 0, 1));
      c.toArray(colors, i * 3);
    }
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(flat);
  };

  readonly box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, dusty = false): void =>
    this.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color, dusty);

  /** A side view as [z, y] points, given a width and a small chamfer */
  readonly slab = (points: Point[], width: number, x: number, color: number, dusty = false, bevel = 0): void => {
    const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 6 });
    // The profile's x becomes the vehicle's length
    this.add(geo.translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2).translate(x, 0, 0), color, dusty);
  };

  readonly bar = (a: THREE.Vector3, b: THREE.Vector3, r: number, color: number, sides = 6): void => {
    const geo = new THREE.CylinderGeometry(r, r, a.distanceTo(b), sides, 1, true);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    this.add(geo.translate(...a.clone().add(b).multiplyScalar(0.5).toArray()), color);
  };

  /** One wheel as rings from the tyre in: [radius, width, colour] */
  readonly wheel = (x: number, y: number, z: number, rings: [number, number, number][]): void => {
    for (const [r, w, color] of rings) this.add(new THREE.CylinderGeometry(r, r, w, 14).rotateZ(Math.PI / 2).translate(x, y, z), color);
  };

  build(name: string): THREE.Mesh {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts)!, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

/** The part of a side view that goes over a wheel, from back to front */
export function wheelArch(z: number, radius: number, from: number, height = radius): Point[] {
  return Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [z - Math.cos(a) * radius, from + Math.sin(a) * height]; });
}

/** Upright boxes standing on the ground, for a vehicle at position: each [from z, to z, top]. Kinematic, so the grid looks for them afresh as they move */
export function vehicleBodies(boxes: [number, number, number][], width: number, position: THREE.Vector3, rotation: number, world: CANNON.World): CANNON.Body[] {
  return boxes.map(([z0, z1, top]) => {
    const body = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0 });
    body.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, top / 2, (z1 - z0) / 2)));
    const at = new THREE.Vector3(0, top / 2, (z0 + z1) / 2).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotation).add(position);
    body.position.set(at.x, at.y, at.z);
    body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rotation);
    body.aabbNeedsUpdate = true;
    world.addBody(body);
    return body;
  });
}
