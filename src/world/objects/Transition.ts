import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTextured, STEEL, RIDDEN } from '@/shaders/GraffitiMaterial';
import { transitionArc } from './extrudeProfile';

type XZ = [x: number, z: number];

/** A corner of the coping, rounded by that radius */
export interface Bend { x: number; z: number; r?: number }

export interface TransitionConfig {
  /** The coping seen from above, in zone coordinates. The deck lies to its left, the face falls away to its right */
  coping: Bend[];
  /** The last bend joins the first */
  closed?: boolean;
  height: number;
  /** Degrees at the lip: 85 sends the rider straight up and back, less throws them forward */
  lip?: number;
  /** Outside edge of the deck: round all of it when closed, else from the end of the coping back to its start. Left out: filled in */
  deck?: XZ[];
}

/** Same top angle as a quarter pipe, so the rider leaves the lip straight up and comes back onto it */
const LIP = 85;
const ARC_SEGMENTS = 14;
const TURN = THREE.MathUtils.degToRad(7.5);
const PIPE_STEP = 0.6;
/** What cannot be ridden is faced with the limestone everything in Amman is */
const CLADDING = 0xe6d5b4;

/** One place on the coping, and which way the deck is from it */
interface Along { x: number; z: number; nx: number; nz: number }

/** Bends rounded off: straights keep only their ends, so a grind along one is a single line */
export function copingLine(bends: Bend[], closed = false): Along[] {
  const out: Along[] = [], n = bends.length;
  const dir = (a: Bend, b: Bend) => { const l = Math.hypot(b.x - a.x, b.z - a.z); return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }; };
  bends.forEach((b, i) => {
    const before = closed || i > 0 ? dir(bends[(i + n - 1) % n], b) : null, after = closed || i < n - 1 ? dir(b, bends[(i + 1) % n]) : null;
    const [p, q] = [before ?? after!, after ?? before!];
    const turn = Math.atan2(p.x * q.z - p.z * q.x, p.x * q.x + p.z * q.z), r = b.r ?? 0;
    if (!before || !after || Math.abs(turn) < 1e-4 || r === 0) { out.push({ x: b.x, z: b.z, nx: q.z, nz: -q.x }); return; }
    const back = r * Math.tan(Math.abs(turn) / 2), side = Math.sign(turn);
    // The middle of the round corner is on the inside of the turn
    const cx = b.x - p.x * back - p.z * r * side, cz = b.z - p.z * back + p.x * r * side;
    const steps = Math.max(2, Math.ceil(Math.abs(turn) / TURN));
    for (let k = 0; k <= steps; k++) {
      const a = turn * k / steps, c = Math.cos(a), s = Math.sin(a), tx = p.x * c - p.z * s, tz = p.x * s + p.z * c;
      out.push({ x: cx + tz * r * side, z: cz - tx * r * side, nx: tz, nz: -tx });
    }
  });
  if (closed) out.push({ ...out[0] });
  // Where two round corners meet with nothing between them, one place is enough
  return out.filter((p, i) => i === 0 || Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z) > 1e-6);
}

/**
 * A quarter pipe that follows any line: bowls, pockets, hips and volcanoes poured with their deck in one piece.
 * It is seen and ridden on the same triangles.
 */
export class Transition {
  readonly mesh = new THREE.Group();
  readonly body: CANNON.Body;

  constructor({ coping, closed = false, height, lip = LIP, deck }: TransitionConfig, world: CANNON.World) {
    const top = THREE.MathUtils.degToRad(lip), radius = height / (1 - Math.cos(top)), run = radius * Math.sin(top);
    const line = copingLine(coping, closed), arc = transitionArc(-run, radius, top, ARC_SEGMENTS), n = arc.length;

    const face: number[] = [], faceIndex: number[] = [];
    for (const p of line) for (const a of arc) face.push(p.x + p.nx * a.x, a.y, p.z + p.nz * a.x);
    for (let i = 0; i < line.length - 1; i++) for (let j = 0; j < n - 1; j++) {
      const a = i * n + j, b = a + n;
      faceIndex.push(a, b, a + 1, b, b + 1, a + 1);
    }

    const edge: XZ[] = line.map((p) => [p.x, p.z]), flat: number[] = [], flatIndex: number[] = [], back: number[] = [], backIndex: number[] = [];
    if (closed) edge.pop();
    const outline = !deck ? edge : closed ? deck : [...edge, ...deck], holes = deck && closed ? [edge] : [];
    const v2 = (ps: XZ[]) => ps.map(([x, z]) => new THREE.Vector2(x, z));
    const contour = v2(outline), inner = holes.map(v2), all = [...contour, ...inner.flat()];
    for (const p of all) flat.push(p.x, height, p.y);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, inner)) {
      const [p, q, r] = [all[a], all[b], all[c]];
      // Whichever way round leaves it facing up
      flatIndex.push(...((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) > 0 ? [a, c, b] : [a, b, c]));
    }

    // Every outside edge that is not the coping gets a wall down to the ground; an open run's cut ends get theirs too
    const quad = (a: XZ, b: XZ) => {
      const at = back.length / 3;
      back.push(a[0], 0, a[1], b[0], 0, b[1], b[0], height, b[1], a[0], height, a[1]);
      backIndex.push(at, at + 1, at + 2, at, at + 2, at + 3);
    };
    if (deck) {
      const ring = closed ? [...deck, deck[0]] : [edge[edge.length - 1], ...deck, edge[0]];
      const clockwise = THREE.ShapeUtils.area(contour) > 0;
      for (let i = 0; i < ring.length - 1; i++) if (clockwise) quad(ring[i + 1], ring[i]); else quad(ring[i], ring[i + 1]);
    }
    if (!closed) for (const [p, last] of [[line[0], false], [line[line.length - 1], true]] as const) {
      const side = [...arc, new THREE.Vector2(0, 0)], at = back.length / 3;
      for (const s of side) back.push(p.x + p.nx * s.x, s.y, p.z + p.nz * s.x);
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(side, [])) backIndex.push(...(last ? [at + a, at + b, at + c] : [at + a, at + c, at + b]));
    }

    const concrete = createTextured('concrete_bare', 2, RIDDEN), stone = createTextured('stonewall', 3, CLADDING);
    const vertices: number[] = [], indices: number[] = [];
    for (const [pos, index, material] of [[face, faceIndex, concrete], [flat, flatIndex, concrete], [back, backIndex, stone]] as const) {
      if (index.length === 0) continue;
      const base = vertices.length / 3, geo = new THREE.BufferGeometry();
      for (const v of pos) vertices.push(v);
      for (const i of index) indices.push(i + base);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex([...index]);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, material);
      m.castShadow = m.receiveShadow = true;
      this.mesh.add(m);
    }

    const pipe: THREE.Vector3[] = [];
    for (let i = 0; i < line.length - 1; i++) {
      const start = new THREE.Vector3(line[i].x, height, line[i].z), end = new THREE.Vector3(line[i + 1].x, height, line[i + 1].z);
      const grind = new THREE.Object3D();
      grind.userData.grindPath = { start, end };
      this.mesh.add(grind);
      const pieces = Math.ceil(start.distanceTo(end) / PIPE_STEP);
      for (let k = 0; k < pieces; k++) pipe.push(start.clone().lerp(end, k / pieces).setY(height - 0.02));
      if (!closed && i === line.length - 2) pipe.push(end.clone().setY(height - 0.02));
    }
    const steel = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pipe, closed), pipe.length * 2, 0.035, 6, closed), STEEL);
    steel.castShadow = true;
    this.mesh.add(steel);

    this.body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Trimesh(vertices, indices) });
    this.body.aabbNeedsUpdate = true;
    world.addBody(this.body);
  }
}
