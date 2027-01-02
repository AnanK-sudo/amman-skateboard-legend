import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { Zone, ZoneConfig } from '../ZoneBase';
import { Bank } from '../objects/Bank';
import { Handrail } from '../objects/Handrail';
import { Ledge } from '../objects/Ledge';
import { Platform } from '../objects/Platform';
import { Pyramid } from '../objects/Pyramid';
import { QuarterPipe } from '../objects/QuarterPipe';
import { Rail } from '../objects/Rail';
import { Rollers } from '../objects/Rollers';
import { Stairs } from '../objects/Stairs';
import { Transition } from '../objects/Transition';
import { roofGear, roofsOf } from '../objects/RoofGear';
import { ART_WALL, ART_WALLS } from '@/world/artWalls';
import { createTextured, ROAD_TINT } from '@/shaders/GraffitiMaterial';
import { FloodMast, type Flood } from '../objects/FloodMast';
import { createSurface } from '@/shaders/surface';
import { planeWithWorldUVs } from '@/world/geometry/worldUV';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { placeAll, kitsFor } from '@/world/assets/place';
import { THE_WADI_LAYOUT } from './layouts/theWadi';
import { THE_WADI_CROWD, THE_WADI_PEOPLE } from './layouts/theWadi.people';
import { THE_WADI_PICKUPS } from './layouts/theWadi.pickups';

/** Seven stairs of 0.18 */
export const TERRACE = 1.26;
export const BOWL_DECK = 2.2;

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * A whole skatepark poured in concrete, in the valley south of the Skate Park. North is -Z, where the gate is.
 * The terrace with the seven stairs is along the south, the bowl in the north east, the vert ramp in the south east,
 * and the pocket (a quarter pipe that turns a corner) takes the west and north sides round the funbox.
 */
export class TheWadi implements Zone {
  readonly config: ZoneConfig = { id: 'wadi', name: 'The Wadi', spawnPoint: at(-1, TERRACE + 1, 25) };
  readonly kits = kitsFor(THE_WADI_LAYOUT.placements);
  readonly layout = THE_WADI_LAYOUT;
  readonly people = THE_WADI_PEOPLE;
  readonly crowd = THE_WADI_CROWD;
  readonly pickups = THE_WADI_PICKUPS;
  readonly floods: Flood[] = [{ x: -42, z: -20, aim: [-26, -13] }, { x: 42, z: -21, aim: [27, -13] }, { x: -42, z: 16, aim: [-24, 9] }, { x: 42, z: 12, aim: [28, 7] }, { x: -8.8, z: -30.4, aim: [-2, -15] }, { x: 13, z: 29, aim: [5, 11] }];
  private ctx: ZoneContext | null = null;
  private bodies: CANNON.Body[] = [];
  private world: CANNON.World | null = null;

  load(scene: THREE.Scene, world: CANNON.World): void {
    const ctx = this.ctx = new ZoneContext(scene, world);
    this.world = world;
    // The pieces add their own body to the world
    const put = ({ mesh, body }: { mesh: THREE.Object3D; body: CANNON.Body }) => { ctx.add(mesh); this.bodies.push(body); };

    for (const f of this.floods) put(new FloodMast(f, world));

    const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
    ground.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    ctx.addBody(ground);
    const lay = (w: number, d: number, x: number, y: number, z: number, material: THREE.Material) => {
      const m = new THREE.Mesh(planeWithWorldUVs(w, d), material);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      ctx.add(m);
    };
    lay(86, 62, 0, 0, 0, createSurface('slab', 0xc0bbb0, 0.44));
    lay(110, 4, 0, 0.01, -33.2, createTextured('sidewalk', 2, 0xf2e8d5));
    lay(110, 9, 0, 0.01, -39.8, createTextured('road2', 6, ROAD_TINT));

    // === THE BOWL: open to the west, with a volcano in the middle ===
    put(new Transition({
      height: BOWL_DECK,
      coping: [
        { x: 10, z: -17 }, { x: 14, z: -17, r: 1.5 }, { x: 14, z: -24, r: 5 }, { x: 36, z: -24, r: 5 },
        { x: 36, z: 2, r: 5 }, { x: 14, z: 2, r: 5 }, { x: 14, z: -5, r: 1.5 }, { x: 10, z: -5 },
      ],
      deck: [[10, 6], [40, 6], [40, -28], [10, -28]],
    }, world));
    put(new Transition({ height: 1.1, lip: 42, closed: true, coping: [{ x: 23.5, z: -12.5, r: 1.5 }, { x: 23.5, z: -9.5, r: 1.5 }, { x: 26.5, z: -9.5, r: 1.5 }, { x: 26.5, z: -12.5, r: 1.5 }] }, world));
    // Up to the deck from the south, and quarters on its west side to turn the street course round
    put(new Bank({ position: at(25, 0, 8.9), width: 8, height: BOWL_DECK, depth: 5.8 }, world));
    for (const [z, width] of [[-23, 9], [0.5, 10]]) put(new QuarterPipe({ position: at(8.7, 0, z), width, height: BOWL_DECK, deckDepth: 0.2 }, world));

    // === THE VERT RAMP ===
    put(new QuarterPipe({ position: at(34.33, 0, 20.5), width: 10, height: 2.8, deckDepth: 1.6 }, world));
    put(new QuarterPipe({ position: at(21.67, 0, 20.5), width: 10, height: 2.8, deckDepth: 1.6, rotation: Math.PI }, world));
    put(new Rollers({ position: at(13, 0, 20), count: 3, spacing: 4.5, height: 0.55, width: 4, rotation: Math.PI / 2 }, world));

    // === THE POCKET: up the west side and round the corner along the north ===
    put(new Transition({ height: 1.8, coping: [{ x: -36, z: 11 }, { x: -36, z: -25, r: 5 }, { x: -14, z: -25 }], deck: [[-14, -28], [-39, -28], [-39, 11]] }, world));

    // The sides of the valley, behind both decks: high enough to hold in whoever flies off a lip
    for (const [x, z, width, depth, height] of [[-39.3, -8.8, 0.6, 39.6, 4.4], [-26.8, -28.3, 25.6, 0.6, 4.4], [40.3, -11.3, 0.6, 34.6, 4.8], [25.3, -28.3, 30.6, 0.6, 4.8]]) {
      const side = new Platform({ position: at(x, 0, z), width, height, depth }, world);
      side.mesh.material = createTextured('stonewall', 3, 0xe6d5b4);
      put(side);
    }

    // === THE STREET COURSE ===
    put(new Pyramid({ position: at(-14, 0, -5), width: 13, depth: 11, height: 1.2, topWidth: 5, topDepth: 4 }, world));
    put(new Rail({ position: at(-14, 1.2, -6.3), length: 4, height: 0.45 }, world));
    put(new Rail({ position: at(-26, 0, 7), length: 6, height: 0.4 }, world));
    put(new Ledge({ position: at(-12, 0, 8), length: 8, height: 0.42, width: 0.6 }, world));
    put(new Platform({ position: at(ART_WALLS.wadi.x, 0, ART_WALLS.wadi.z), ...ART_WALL }, world));

    // === THE TERRACE and its seven stairs ===
    const terrace = new Platform({ position: at(-13, 0, 22.5), width: 42, height: TERRACE, depth: 11 }, world);
    terrace.mesh.material = createTextured('sidewalk', 2, 0xf2e8d5);
    put(terrace);
    const stairs = new Stairs({ position: at(-1, 0, 15.04), steps: 7, stepWidth: 6 }, world);
    ctx.add(stairs.group);
    this.bodies.push(...stairs.bodies);
    put(new Handrail({ from: at(-2.4, TERRACE + 0.55, 17.8), to: at(-2.4, 0.55, 14.2), floor: ({ z }) => (z > 17 ? TERRACE : 0) }, world));
    put(new Platform({ position: at(2.3, 0, 15.6), width: 0.6, height: TERRACE, depth: 2.8 }, world));
    put(new Ledge({ position: at(2.3, TERRACE, 16.4), length: 4.4, height: 0.4, width: 0.6, rotation: Math.PI / 2 }, world));
    put(new Bank({ position: at(-14, 0, 15), width: 10, height: TERRACE, depth: 4, rotation: Math.PI }, world));
    put(new Ledge({ position: at(-25, TERRACE, 22), length: 8, height: 0.42, width: 0.6 }, world));
    put(new Platform({ position: at(-13, TERRACE, 23.5), width: 5, height: 0.25, depth: 3 }, world));

    placeAll(ctx, THE_WADI_LAYOUT.placements);
    roofsOf(THE_WADI_LAYOUT.placements).forEach((r, i) => ctx.add(roofGear(r, 400 + i)));
  }

  unload(): void {
    this.ctx?.dispose();
    this.ctx = null;
    for (const b of this.bodies) this.world?.removeBody(b);
    this.bodies = [];
  }
}
