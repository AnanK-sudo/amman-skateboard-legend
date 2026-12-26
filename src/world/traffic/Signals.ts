import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { STEEL } from '@/shaders/GraffitiMaterial';
import type { Crossing } from './circuit';

/** Seconds of each. Short, as it is a small town */
const GREEN = 17, AMBER = 2, RED = 11;
/** Seconds into red in which people set off across, with time left to get over */
const WALK = [0.6, 2.2];
const CYCLE = GREEN + AMBER + RED;
const POLE = 3.5;
const COLORS = { red: 0xff2b1c, amber: 0xffa41c, green: 0x27e07a };
type Lamp = keyof typeof COLORS;
const OFF = 0.1;
const BOX = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.55 });

/** A line across the road that nobody drives over on red */
export interface StopLine { s: number; red: boolean }

/** The lights at one crossing: both ways turn together */
export class Signal {
  readonly mesh = new THREE.Group();
  readonly lines: StopLine[];
  private readonly lamps: Record<Lamp, THREE.MeshBasicMaterial>;
  private time: number;

  /** at: how far round the circuit the two stop lines are. offset: seconds into its round at the start */
  constructor({ poles }: Crossing, at: number[], offset: number, world: CANNON.World) {
    this.time = offset;
    this.lines = at.map((s) => ({ s, red: false }));
    const lamp = () => new THREE.MeshBasicMaterial({ toneMapped: false });
    this.lamps = { red: lamp(), amber: lamp(), green: lamp() };
    for (const { x, z, faces } of poles) {
      const post = new THREE.Group();
      post.position.set(x, 0, z);
      post.rotation.y = faces;
      const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, dz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(0, y, dz); m.castShadow = true; post.add(m); };
      add(new THREE.CylinderGeometry(0.06, 0.08, POLE, 10), STEEL, POLE / 2);
      add(new THREE.BoxGeometry(0.36, 1.02, 0.24), BOX, POLE + 0.3, 0.04);
      (['green', 'amber', 'red'] as const).forEach((k, i) => {
        add(new THREE.CircleGeometry(0.115, 20), this.lamps[k], POLE - 0.02 + i * 0.32, 0.168);
        const hood = new THREE.CylinderGeometry(0.14, 0.14, 0.16, 14, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2);
        add(hood, HOOD, POLE - 0.02 + i * 0.32, 0.24);
      });
      this.mesh.add(post);
      const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0, shape: new CANNON.Box(new CANNON.Vec3(0.1, POLE / 2, 0.1)) });
      body.position.set(x, POLE / 2, z);
      world.addBody(body);
    }
    this.show();
  }

  get showing(): Lamp { return this.time < GREEN ? 'green' : this.time < GREEN + AMBER ? 'amber' : 'red'; }

  /** Now is the time to step off the kerb */
  get walk(): boolean { const red = this.time - GREEN - AMBER; return red > WALK[0] && red < WALK[1]; }

  /** True as it turns green. stay: once green, it waits for somebody */
  update(dt: number, stay = false): boolean {
    const was = this.showing;
    if (!stay || was !== 'green') this.time = (this.time + dt) % CYCLE;
    if (this.showing === was) return false;
    this.show();
    return this.showing === 'green';
  }

  private show(): void {
    const now = this.showing;
    for (const k of Object.keys(COLORS) as Lamp[]) this.lamps[k].color.set(COLORS[k]).multiplyScalar(k === now ? 1.6 : OFF);
    for (const l of this.lines) l.red = now !== 'green';
  }
}

const HOOD = BOX.clone();
HOOD.side = THREE.DoubleSide;
