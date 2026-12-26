import * as THREE from 'three';
import { patch } from '@/shaders/patch';
import { glow } from '../Lamps';
import type { VehicleState } from './Traffic';

const HEAD = new THREE.Color(0xffe3b0), TAIL = new THREE.Color(0xff2a18);
/** How bright the back lamps are while rolling, and on the brakes */
const RUNNING = 0.4, BRAKING = 1.3;
/** Losing speed faster than this, m/s², is braking. Below WAITING it stands on the pedal */
const SLOWING = 0.4, WAITING = 0.3;
const GLOW = 1.5;
/** The patch of road the headlights reach: its length, how far it runs back under the nose, how much wider than the vehicle, and how bright */
const BEAM = { length: 9, under: 2.6, wider: 1.6, level: 0.42 };

interface Rig { car: VehicleState; group: THREE.Group; colors: THREE.BufferAttribute; speed: number }

/** Headlights, the road in front of them and brake lights. Pictures of light, not lamps: they cost no shading */
export class VehicleLights {
  private readonly rigs: Rig[];
  private readonly glowing = new THREE.PointsMaterial({ size: GLOW, map: glow(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  private readonly road = new THREE.MeshBasicMaterial({ color: HEAD, map: glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -2 });

  constructor(cars: readonly VehicleState[]) {
    // The lamps are set into the bodywork: drawn this much nearer, they are not lost inside it
    patch(this.glowing, 'proud', (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 near = projectionMatrix * (mvPosition + vec4(normalize(-mvPosition.xyz) * 0.45, 0.0));\ngl_Position.z = near.z / near.w * gl_Position.w;'); });
    this.rigs = cars.map((car) => {
      const { head, tail } = car.vehicle.lamps, group = new THREE.Group();
      group.name = 'vehicle-lights';
      group.visible = false;
      const at = [head, tail].flatMap(([x, y, z]) => [new THREE.Vector3(x, y, z), new THREE.Vector3(-x, y, z)]);
      const geo = new THREE.BufferGeometry().setFromPoints(at), colors = new THREE.BufferAttribute(new Float32Array(12), 3);
      geo.setAttribute('color', colors);
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(car.half * 2 + BEAM.wider, BEAM.length).rotateX(-Math.PI / 2), this.road);
      beam.position.set(0, 0.07, head[2] + BEAM.length / 2 - BEAM.under);
      group.add(new THREE.Points(geo, this.glowing), beam);
      car.vehicle.mesh.add(group);
      return { car, group, colors, speed: car.speed };
    });
  }

  /** 0 off to 1 full */
  set(level: number): void {
    this.glowing.opacity = level;
    this.road.opacity = BEAM.level * level;
    for (const r of this.rigs) r.group.visible = level > 0;
  }

  update(dt: number): void {
    if (dt <= 0) return;
    for (const r of this.rigs) {
      const { speed } = r.car, braking = speed < WAITING || (r.speed - speed) / dt > SLOWING, level = braking ? BRAKING : RUNNING;
      r.speed = speed;
      for (const i of [0, 1]) {
        r.colors.setXYZ(i, HEAD.r, HEAD.g, HEAD.b);
        r.colors.setXYZ(i + 2, TAIL.r * level, TAIL.g * level, TAIL.b * level);
      }
      r.colors.needsUpdate = true;
    }
  }
}
