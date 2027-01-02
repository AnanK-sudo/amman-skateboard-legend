import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Zone, ZoneConfig } from '../ZoneBase';
import { Rail } from '../objects/Rail';
import { Stairs } from '../objects/Stairs';
import { FloodMast, type Flood } from '../objects/FloodMast';
import { Ledge } from '../objects/Ledge';
import { Platform } from '../objects/Platform';
import { ART_WALL, ART_WALLS } from '@/world/artWalls';
import { Bank } from '../objects/Bank';
import { LaunchRamp } from '../objects/LaunchRamp';
import { QuarterPipe } from '../objects/QuarterPipe';
import { createTextured } from '@/shaders/GraffitiMaterial';
import { lightAtNight } from '@/shaders/night';
import { boxWithWorldUVs, planeWithWorldUVs } from '@/world/geometry/worldUV';
import { ZoneContext } from '@/world/assets/ZoneContext';
import { placeAll, kitsFor } from '@/world/assets/place';
import { STREET_SPOT_PEOPLE } from './layouts/streetSpot.people';
import { STREET_SPOT_PICKUPS } from './layouts/streetSpot.pickups';
import { roofGear, roofsOf } from '../objects/RoofGear';
import { rowFloors } from '../objects/RowFloors';
import { STREET_SPOT_FLOORS, STREET_SPOT_LAYOUT, STREET_SPOT_ROOFS, STREET_SPOT_VOLUMES } from './layouts/streetSpot';

const SIDEWALK = createTextured('sidewalk', 2, 0xe8dcc4);
const DUMPSTER_GREEN = createTextured('metal', 2, 0x4f7a58);
const DUMPSTER_BLUE = createTextured('metal', 2, 0x3f6b94);
const BARRIER = createTextured('concrete_bare', 2, 0xc9c9c4);

export class StreetSpot implements Zone {
  readonly kits: string[] = kitsFor(STREET_SPOT_LAYOUT.placements);
  readonly layout = STREET_SPOT_LAYOUT;
  readonly people = STREET_SPOT_PEOPLE;
  readonly pickups = STREET_SPOT_PICKUPS;
  readonly config: ZoneConfig = {
    id: 'street',
    name: 'Street Spot',
    spawnPoint: new THREE.Vector3(0, 1, 10),
  };

  /** At the four corners of the plaza */
  readonly floods: Flood[] = [{ x: -33, z: -19.4, aim: [-17, -8] }, { x: 28, z: -19.6, aim: [15, -8] }, { x: -33, z: 19.4, aim: [-17, 9] }, { x: 28, z: 19.6, aim: [15, 9] }];

  private objects: THREE.Object3D[] = [];
  private bodies: CANNON.Body[] = [];
  private ctx: ZoneContext | null = null;

  load(scene: THREE.Scene, world: CANNON.World): void {
    for (const f of this.floods) this.put(scene, new FloodMast(f, world));
    const ground = new THREE.Mesh(
      planeWithWorldUVs(140, 84),
      createTextured('sidewalk', 2.5, 0xd8d0c0)
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    this.objects.push(ground);

    // 3-stair
    const stairs3 = new Stairs({ position: new THREE.Vector3(-10, 0, -5), steps: 3, stepWidth: 4 }, world);
    scene.add(stairs3.group); this.objects.push(stairs3.group); this.bodies.push(...stairs3.bodies);

    // 5-stair with handrail
    const stairs5 = new Stairs({ position: new THREE.Vector3(0, 0, -8), steps: 5, stepWidth: 5 }, world);
    scene.add(stairs5.group); this.objects.push(stairs5.group); this.bodies.push(...stairs5.bodies);
    const handrail5 = new Rail({ position: new THREE.Vector3(2, 0, -9), length: 3, height: 0.7, rotation: 0.35 }, world);
    scene.add(handrail5.mesh); this.objects.push(handrail5.mesh); this.bodies.push(handrail5.body);

    // 8-stair with handrail
    const stairs8 = new Stairs({ position: new THREE.Vector3(12, 0, -5), steps: 8, stepWidth: 6 }, world);
    scene.add(stairs8.group); this.objects.push(stairs8.group); this.bodies.push(...stairs8.bodies);
    const handrail8 = new Rail({ position: new THREE.Vector3(15, 0, -7), length: 4.5, height: 0.8, rotation: 0.3 }, world);
    scene.add(handrail8.mesh); this.objects.push(handrail8.mesh); this.bodies.push(handrail8.body);

    // The stairs lead up to decks, ridden onto by the bank behind them
    const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    for (const [x, z, width, height, depth, run] of [
      [-10, -4.16, 4, 0.54, 4, 2.2], [0, -6.6, 5, 0.9, 4, 3.7], [12, -2.76, 6, 1.44, 4.6, 5.9],
    ]) {
      this.put(scene, new Platform({ position: at(x, 0, z + depth / 2), width, height, depth }, world));
      this.put(scene, new Bank({ position: at(x, 0, z + depth + run / 2), width, height, depth: run }, world));
    }
    // Hubbas: out along the deck edge and over the stairs
    this.put(scene, new Ledge({ position: at(9.3, 1.44, -0.3), length: 4.6, height: 0.4, width: 0.5, rotation: Math.PI / 2 }, world));
    this.put(scene, new Ledge({ position: at(-2.2, 0.9, -4.7), length: 3.6, height: 0.4, width: 0.5, rotation: Math.PI / 2 }, world));

    // Half-pipe, open toward the middle of the plaza
    this.put(scene, new Platform({ position: at(ART_WALLS.street.x, 0, ART_WALLS.street.z), ...ART_WALL }, world));
    this.put(scene, new QuarterPipe({ position: at(25, 0, 15.5), width: 11, height: 2.3, rotation: -Math.PI / 2 }, world));
    this.put(scene, new QuarterPipe({ position: at(25, 0, 0.5), width: 11, height: 2.3, rotation: Math.PI / 2 }, world));

    // Over the dumpsters, and up onto the loading dock
    this.put(scene, new LaunchRamp({ position: at(-15.6, 0, 5), width: 3.2, height: 1.25, rotation: Math.PI }, world));
    this.put(scene, new Bank({ position: at(-27, 0, 5), width: 5, height: 1.1, depth: 4, rotation: -Math.PI / 2 }, world));
    this.put(scene, new LaunchRamp({ position: at(-15, 0, -9.3), width: 3.2, height: 1.25, rotation: Math.PI / 2 }, world));

    // Long ledge
    const ledge1 = new Ledge({ position: new THREE.Vector3(-8, 0, 8), length: 8, height: 0.4, width: 0.5 }, world);
    scene.add(ledge1.mesh); this.objects.push(ledge1.mesh); this.bodies.push(ledge1.body);

    // Bench
    const bench = new Ledge({ position: new THREE.Vector3(8, 0, 10), length: 2, height: 0.45, width: 0.6 }, world);
    scene.add(bench.mesh); this.objects.push(bench.mesh); this.bodies.push(bench.body);

    // Loading dock
    const dock = new Platform({ position: new THREE.Vector3(-15, 0, -15), width: 6, height: 1.2, depth: 4 }, world);
    scene.add(dock.mesh); this.objects.push(dock.mesh); this.bodies.push(dock.body);
    // A slope up its front from the back of the kicker: a jump off the kicker that comes up short rolls up it
    this.put(scene, new Bank({ position: at(-15, 0, -11.95), width: 6, height: 1.2, depth: 2.1 }, world));

    // Flat rail
    const flatRail = new Rail({ position: new THREE.Vector3(0, 0, 15), length: 7, height: 0.35 }, world);
    scene.add(flatRail.mesh); this.objects.push(flatRail.mesh); this.bodies.push(flatRail.body);

    // Ground physics body — required for raycast ground detection
    const groundBody = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Plane(),
    });
    groundBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    world.addBody(groundBody);
    this.bodies.push(groundBody);

    // Elevated curb sections along edges — simulate sidewalks
    const curbPositions: [number, number, number][] = [
      [-35, 0, 0],
      [-35, 0, 15],
      [-35, 0, -15],
      [35, 0, 0],
      [35, 0, 15],
      [35, 0, -15],
    ];
    for (const [cx, cy, cz] of curbPositions) {
      const curb = new Platform(
        { position: new THREE.Vector3(cx, cy, cz), width: 2, height: 0.18, depth: 12 },
        world,
      );
      curb.mesh.material = SIDEWALK;
      scene.add(curb.mesh);
      this.objects.push(curb.mesh);
      this.bodies.push(curb.body);
    }

    // Front/back curbs
    // The north one in one strip: in pieces it left holes in the kerb. Last: how long
    const edgeCurbPositions: [number, number, number, number][] = [[0, 0, -35, 44], [0, 0, 35, 14]];
    for (const [cx, cy, cz, width] of edgeCurbPositions) {
      const curb = new Platform(
        { position: new THREE.Vector3(cx, cy, cz), width, height: 0.15, depth: 2 },
        world,
      );
      curb.mesh.material = SIDEWALK;
      scene.add(curb.mesh);
      this.objects.push(curb.mesh);
      this.bodies.push(curb.body);
    }

    // Dumpsters / barriers for visual interest
    const dumpster1 = new Platform(
      { position: new THREE.Vector3(-20, 0, 5), width: 1.2, height: 1.4, depth: 2.4 },
      world,
    );
    dumpster1.mesh.material = DUMPSTER_GREEN;
    scene.add(dumpster1.mesh);
    this.objects.push(dumpster1.mesh);
    this.bodies.push(dumpster1.body);

    const dumpster2 = new Platform(
      { position: new THREE.Vector3(-22, 0, 5), width: 1.2, height: 1.4, depth: 2.4 },
      world,
    );
    dumpster2.mesh.material = DUMPSTER_BLUE;
    scene.add(dumpster2.mesh);
    this.objects.push(dumpster2.mesh);
    this.bodies.push(dumpster2.body);

    const barrier1 = new Platform(
      { position: new THREE.Vector3(20, 0, -18), width: 0.4, height: 0.8, depth: 3 },
      world,
    );
    barrier1.mesh.material = BARRIER;
    scene.add(barrier1.mesh);
    this.objects.push(barrier1.mesh);
    this.bodies.push(barrier1.body);

    const barrier2 = new Platform(
      { position: new THREE.Vector3(24, 0, -18), width: 0.4, height: 0.8, depth: 3 },
      world,
    );
    barrier2.mesh.material = BARRIER;
    scene.add(barrier2.mesh);
    this.objects.push(barrier2.mesh);
    this.bodies.push(barrier2.body);

    const barrier3 = new Platform(
      { position: new THREE.Vector3(28, 0, -18), width: 0.4, height: 0.8, depth: 3 },
      world,
    );
    barrier3.mesh.material = BARRIER;
    scene.add(barrier3.mesh);
    this.objects.push(barrier3.mesh);
    this.bodies.push(barrier3.body);

    this.ctx = new ZoneContext(scene, world);
    for (const v of STREET_SPOT_VOLUMES) {
      const mesh = new THREE.Mesh(boxWithWorldUVs(v.w, v.h, v.d), lightAtNight(createTextured(v.tex, 3, v.tint), 'wall'));
      mesh.position.set(v.x, v.h / 2, v.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.ctx.add(mesh);
      const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
      body.addShape(new CANNON.Box(new CANNON.Vec3(v.w / 2, v.h / 2, v.d / 2)));
      body.position.set(v.x, v.h / 2, v.z);
      this.ctx.addBody(body);
    }
    placeAll(this.ctx, STREET_SPOT_LAYOUT.placements);
    for (const f of STREET_SPOT_FLOORS) this.ctx.add(rowFloors(f));
    [...STREET_SPOT_ROOFS, ...roofsOf(STREET_SPOT_LAYOUT.placements)].forEach((r, i) => this.ctx!.add(roofGear(r, i)));
    // The kit's dumpsters over the two boxes that stop the rider
    for (const [box, id] of [[dumpster1, 'urban-street/dumpster_full_lid_open'], [dumpster2, 'urban-street/dumpster_lid_closed_blue']] as const) {
      const model = this.ctx.lib.instance(id);
      if (!model) continue;
      model.position.set(box.mesh.position.x, 0, box.mesh.position.z);
      model.scale.setScalar(0.66);
      this.ctx.add(model);
      box.mesh.removeFromParent();
    }
  }

  private put(scene: THREE.Scene, thing: { mesh: THREE.Object3D; body: CANNON.Body }): void {
    scene.add(thing.mesh);
    this.objects.push(thing.mesh);
    this.bodies.push(thing.body);
  }

  unload(scene: THREE.Scene, world: CANNON.World): void {
    this.ctx?.dispose();
    this.ctx = null;
    for (const obj of this.objects) scene.remove(obj);
    for (const body of this.bodies) world.removeBody(body);
    this.objects = [];
    this.bodies = [];
  }
}
