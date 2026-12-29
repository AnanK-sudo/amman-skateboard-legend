import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { Zone, ZoneConfig } from '../ZoneBase';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { createTextured, RIDDEN, ROAD_TINT } from '@/shaders/GraffitiMaterial';
import { boxWithWorldUVs, planeWithWorldUVs } from '@/world/geometry/worldUV';
import { Handrail } from '../objects/Handrail';
import { QuarterPipe } from '../objects/QuarterPipe';
import { stoneHouse } from '../objects/StoneHouse';
import { skin, skinBodies } from '../objects/Sweep';
import { COURSE, HILL_END, LIP, MEGA, RAIL, START, WALL_FOOT, centreAt, heightAt, type CoursePiece } from './layouts/citadel';

/** The low walls down the street: something to grind, and what keeps the rider on it */
const WALL = { high: 0.5, thick: 0.4 };
/** Level ground either side of the street for the houses, and how far out the cliff under it ends */
const TERRACE = 9, FOOT = 3.4;
const HOUSE = { every: 13, w: 8.5, d: 6, tints: [0xe8d9b8, 0xdcc9a2, 0xf0e4c8, 0xd9c7a8] };

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * Jabal al-Qal'a: a street that falls from the Citadel through old houses, and a mega ramp at the bottom of it
 * that throws the rider over a road, down a long landing and up a wall. All of it is one line, see layouts/citadel.ts.
 */
export class Citadel implements Zone {
  readonly config: ZoneConfig = { id: 'citadel', name: 'The Citadel', spawnPoint: v(START.x + 4, START.y + 1, 0) };
  /** Which way the rider looks at the start */
  readonly facing = Math.PI / 2;
  readonly kits: string[] = [];
  private ctx: ZoneContext | null = null;

  load(scene: THREE.Scene, world: CANNON.World): void {
    const ctx = this.ctx = new ZoneContext(scene, world);
    const show = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      ctx.add(mesh);
      return mesh;
    };
    const solid = (lines: THREE.Vector3[][], m: THREE.Material) => { show(skin(lines), m); for (const b of skinBodies(lines)) ctx.addBody(b); };
    const own = (o: { mesh: THREE.Object3D; body: CANNON.Body }) => { world.removeBody(o.body); ctx.add(o.mesh); ctx.addBody(o.body); };
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
      show(boxWithWorldUVs(w, h, d), m).position.set(x, y, z);
      const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)) });
      body.position.set(x, y, z);
      ctx.addBody(body);
    };

    const tar = createTextured('road2', 6, ROAD_TINT), ramp = createTextured('concrete_bare', 2, RIDDEN), stone = createTextured('stonewall', 3, 0xe6d5b4), cap = createTextured('stonewall', 3, 0xf4ead2), earth = createTextured('stucco', 3, 0xb9a888);

    for (const piece of COURSE) this.surface(piece, { tar, ramp, stone, cap }, solid);
    this.hill(solid, stone, earth);
    this.houses(ctx);

    // The rail between the two flights
    {
      const end = (x: number) => v(x, heightAt(x)! + RAIL.high, centreAt(x));
      own(new Handrail({ from: end(RAIL.from), to: end(RAIL.to), floor: (at) => heightAt(at.x) ?? 0 }, world));
    }

    // The road under the big jump
    const lay = (w: number, d: number, x: number, y: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(planeWithWorldUVs(d, w), m);
      // Its length along the road, as the lines painted on it run
      mesh.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      mesh.position.set(x, y, 5);
      mesh.receiveShadow = true;
      ctx.add(mesh);
    };
    lay(9, 58, LIP.x + MEGA.gap / 2, 0.02, tar);
    for (const side of [-1, 1]) lay(2, 58, LIP.x + MEGA.gap / 2 + side * 5.5, 0.03, createTextured('sidewalk', 2, 0xf2e8d5));

    // The wall at the end
    const wall = new QuarterPipe({ position: v(0, 0, 0), width: 30, height: MEGA.wall, deckDepth: 3 }, world);
    const at = WALL_FOOT - wall.footLocalX;
    wall.mesh.position.x = wall.body.position.x = at;
    wall.body.aabbNeedsUpdate = true;
    for (const p of [wall.grindPath.start, wall.grindPath.end]) p.x += at;
    own(wall);

    this.temple(box, cap, stone);
  }

  /** What is ridden, its walls, and what holds it up */
  private surface(piece: CoursePiece, m: Record<'tar' | 'ramp' | 'stone' | 'cap', THREE.Material>, solid: (lines: THREE.Vector3[][], m: THREE.Material) => void): void {
    const { points, half, walled } = piece;
    const line = (side: number, out: number, up: number) => points.map(({ x, y }) => {
      // Square to the road, not to the map, so it stays as wide in the swings
      const turn = Math.atan((centreAt(x + 0.5) - centreAt(x - 0.5)));
      return v(x - Math.sin(turn) * side * (half + out), y + up, centreAt(x) + Math.cos(turn) * side * (half + out));
    });
    const down = (l: THREE.Vector3[]) => l.map((p) => v(p.x, 0, p.z));
    const street = points.filter((p) => p.x <= HILL_END).length;
    const parts: [number, number, THREE.Material][] = piece.walled && street > 1 && street < points.length ? [[0, street, m.tar], [street - 1, points.length, m.ramp]] : [[0, points.length, walled ? m.tar : m.ramp]];
    for (const [a, b, material] of parts) solid([-1, 1].map((s) => line(s, 0, 0).slice(a, b)), material);
    for (const s of [-1, 1]) {
      // Lines go the other way round on the other side, so every skin faces out
      const face = (lines: THREE.Vector3[][], material: THREE.Material) => solid(s > 0 ? lines : lines.slice().reverse(), material);
      if (walled) {
        face([line(s, 0, 0), line(s, 0, WALL.high)], m.stone);
        face([line(s, 0, WALL.high), line(s, WALL.thick, WALL.high)], m.cap);
        face([line(s, WALL.thick, WALL.high), down(line(s, WALL.thick, 0))], m.stone);
        this.copings(line(s, 0, WALL.high).filter((p) => p.x <= HILL_END));
      } else face([line(s, 0, 0), down(line(s, 0, 0))], m.stone);
    }
    // Both ends, down to the ground
    for (const [i, facing] of [[0, -1], [points.length - 1, 1]] as const) {
      const ends = [-1, 1].map((s) => line(s, 0, 0)[i]), order = facing > 0 ? ends : ends.slice().reverse();
      if (ends[0].y > 0.1) solid([down(order), order], m.stone);
    }
  }

  /** The inner edge of a wall, as lines to grind that carry on into each other */
  private copings(edge: THREE.Vector3[]): void {
    for (let i = 0; i + 1 < edge.length; i += 3) {
      const line = new THREE.Object3D();
      line.userData.grindPath = { start: edge[i].clone(), end: edge[Math.min(edge.length - 1, i + 3)].clone() };
      this.ctx!.add(line);
    }
  }

  /** The hill under the street: a terrace either side, then a cliff down to the town */
  private hill(solid: (lines: THREE.Vector3[][], m: THREE.Material) => void, stone: THREE.Material, earth: THREE.Material): void {
    const xs: number[] = [];
    for (let x = START.x; x < HILL_END; x += 4) xs.push(x);
    xs.push(HILL_END);
    const high = (x: number) => (heightAt(x) ?? heightAt(x + 0.1) ?? 0) - 0.25;
    for (const s of [-1, 1]) {
      const line = (out: number, y?: number) => xs.map((x) => v(x, y ?? high(x), centreAt(x) + s * (COURSE[0].half + WALL.thick / 2 + out)));
      const face = (lines: THREE.Vector3[][], m: THREE.Material) => solid(s > 0 ? lines : lines.slice().reverse(), m);
      face([line(0), line(TERRACE)], earth);
      face([line(TERRACE), line(TERRACE + FOOT, 0)], stone);
      for (const [x, facing] of [[START.x, -1], [HILL_END, 1]]) {
        const z = (out: number) => centreAt(x) + s * (COURSE[0].half + WALL.thick / 2 + out), pair = [z(0), z(TERRACE)].sort((a, b) => a - b);
        const order = facing > 0 ? pair : pair.reverse();
        solid([order.map((q) => v(x, 0, q)), order.map((q) => v(x, high(x), q))].map((l) => l), stone);
      }
    }
  }

  private houses(ctx: ZoneContext): void {
    let i = 0;
    for (let x = START.x + 24; x < HILL_END - 8; x += HOUSE.every) for (const s of [-1, 1]) {
      const at = x + (s > 0 ? HOUSE.every / 2 : 0);
      if (at > HILL_END - 6) continue;
      const low = Math.min(heightAt(at + HOUSE.w / 2) ?? Infinity, heightAt(at - HOUSE.w / 2) ?? Infinity, heightAt(at + 0.1) ?? Infinity) - 0.6;
      const h = 5.6 + (i * 37 % 5) * 0.9 + 1.5, z = centreAt(at) + s * (COURSE[0].half + WALL.thick + 1.6 + HOUSE.d / 2);
      const house = stoneHouse({ w: HOUSE.w, h, d: HOUSE.d, color: HOUSE.tints[i++ % HOUSE.tints.length] });
      house.position.set(at, low, z);
      house.rotation.y = s > 0 ? Math.PI : 0;
      ctx.add(house);
      const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Box(new CANNON.Vec3(HOUSE.w / 2, h / 2, HOUSE.d / 2)) });
      body.position.set(at, low + h / 2, z);
      ctx.addBody(body);
    }
  }

  /** What is left of the temple of Hercules: tall columns behind the start, two still carrying their beam */
  private temple(box: (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => void, pale: THREE.Material, stone: THREE.Material): void {
    const y = START.y - 0.25;
    for (const [z, tall] of [[-13, 9], [-9.4, 9], [9.4, 9], [13, 5.5]]) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.74, tall, 18), pale), x = START.x + 5;
      shaft.position.set(x, y + 0.5 + tall / 2, z);
      shaft.castShadow = shaft.receiveShadow = true;
      this.ctx!.add(shaft);
      box(2, 0.5, 2, x, y + 0.25, z, stone);
      box(1.8, 0.4, 1.8, x, y + 0.7 + tall, z, stone);
      const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Box(new CANNON.Vec3(0.6, tall / 2, 0.6)) });
      body.position.set(x, y + 0.5 + tall / 2, z);
      this.ctx!.addBody(body);
    }
    box(1.8, 1.1, 5.6, START.x + 5, y + 10.45, -11.2, pale);
  }

  unload(): void {
    this.ctx?.dispose();
    this.ctx = null;
  }
}
