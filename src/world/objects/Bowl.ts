import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTexturedToon } from '@/shaders/GraffitiMaterial';
import { transitionArc } from './extrudeProfile';

export interface BowlConfig {
  /** Centre of the floor, on the ground */
  position: THREE.Vector3;
  /** Flat floor, before the wall starts to curve */
  floorRadius: number;
  /** Coping height */
  height: number;
  deck?: number;
  /** Width of the way in, radians; 0 closes the ring */
  opening?: number;
  /** Which way it faces: 0 toward +X, then toward +Z */
  facing?: number;
}

/** Same top angle as a quarter pipe, so the rider leaves the lip straight up and comes back onto it */
const TOP_ANGLE = THREE.MathUtils.degToRad(85);
const ARC_SEGMENTS = 14;
const SEGMENT_DEG = 7.5;

/**
 * A quarter pipe bent round a circle, standing on the ground, with a way in left open.
 * It is seen and ridden on the same triangles.
 */
export class Bowl {
  readonly mesh = new THREE.Group();
  readonly body: CANNON.Body;
  /** Radius of the coping and of the outside wall */
  readonly copingRadius: number;
  readonly outerRadius: number;

  constructor(config: BowlConfig, world: CANNON.World) {
    const { position, floorRadius, height, deck = 1, opening = 0, facing = 0 } = config;
    const radius = height / (1 - Math.cos(TOP_ANGLE));
    const wall = transitionArc(floorRadius, radius, TOP_ANGLE, ARC_SEGMENTS);
    this.copingRadius = wall[wall.length - 1].x;
    this.outerRadius = this.copingRadius + deck;

    const from = facing + opening / 2, sweep = Math.PI * 2 - opening;
    const around = Math.max(8, Math.round(THREE.MathUtils.radToDeg(sweep) / SEGMENT_DEG));
    const at = (i: number) => from + sweep * i / around;
    const top = [wall[wall.length - 1], new THREE.Vector2(this.outerRadius, height)];
    const back = [top[1], new THREE.Vector2(this.outerRadius, 0)];
    const parts = [strip(wall, at, around), strip(top, at, around), strip(back, at, around)];
    if (opening > 0) {
      const side = [...wall, top[1], back[1]];
      parts.push(cap(side, at(0), false), cap(side, at(around), true));
    }

    const material = createTexturedToon('concrete_bare', 2, 0xdfe8ee);
    const vertices: number[] = [], indices: number[] = [];
    for (const geo of parts) {
      const base = vertices.length / 3;
      vertices.push(...geo.attributes.position.array);
      indices.push(...Array.from(geo.index!.array, (i) => i + base));
      const m = new THREE.Mesh(geo, material);
      m.castShadow = m.receiveShadow = true;
      this.mesh.add(m);
    }

    const pipe: THREE.Vector3[] = [];
    for (let i = 0; i <= around; i++) pipe.push(new THREE.Vector3(Math.cos(at(i)) * this.copingRadius, height - 0.02, Math.sin(at(i)) * this.copingRadius));
    const coping = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pipe, opening === 0), around * 2, 0.035, 6, opening === 0),
      new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.8, roughness: 0.35 }),
    );
    coping.castShadow = true;
    this.mesh.add(coping);
    // One short line per segment of the coping; a grind carries on from each into the next
    for (let i = 0; i < around; i++) {
      const line = new THREE.Object3D();
      line.userData.grindPath = { start: pipe[i].clone().setY(height).add(position), end: pipe[i + 1].clone().setY(height).add(position) };
      this.mesh.add(line);
    }
    this.mesh.position.copy(position);

    this.body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
    this.body.addShape(new CANNON.Trimesh(vertices, indices));
    this.body.position.set(position.x, position.y, position.z);
    this.body.aabbNeedsUpdate = true;
    world.addBody(this.body);
  }
}

/** The profile (x outward, y up) swept round the circle; faces look back along the profile's left side, into the bowl and up */
function strip(profile: THREE.Vector2[], at: (i: number) => number, around: number): THREE.BufferGeometry {
  const pos: number[] = [], index: number[] = [], n = profile.length;
  for (let i = 0; i <= around; i++) for (const p of profile) pos.push(Math.cos(at(i)) * p.x, p.y, Math.sin(at(i)) * p.x);
  for (let i = 0; i < around; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j, b = a + n;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return finish(pos, index);
}

/** Closes the cut end at that angle */
function cap(side: THREE.Vector2[], angle: number, last: boolean): THREE.BufferGeometry {
  const pos = side.flatMap((p) => [Math.cos(angle) * p.x, p.y, Math.sin(angle) * p.x]);
  const index = THREE.ShapeUtils.triangulateShape(side, []).flatMap(([a, b, c]) => last ? [a, b, c] : [a, c, b]);
  return finish(pos, index);
}

function finish(pos: number[], index: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
