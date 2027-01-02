import * as THREE from 'three';
import { nightLevel } from '@/shaders/night';
import { rimColor, rimLevel } from '@/shaders/rim';
import type { CloudDome } from '@/shaders/clouds';
import type { VapourLook } from '@/effects/VapourPass';
import { wetness } from '@/shaders/wet';
import type { GradeLook } from '@/effects/GradeEffect';
import type { LightRig } from './environment';

export type Time = 'day' | 'sunset' | 'night';
export type TimeChoice = Time | 'auto';

interface Look {
  /** Towards the sun, or the moon */
  sun: [number, number, number];
  sunColor: number; sunLevel: number;
  zenith: number; middle: number; horizon: number; haze: number;
  fog: number;
  cloud: number; /** How much of the sky they fill, see CloudDome */ cover: number;
  skyLight: number; groundLight: number; hemisphere: number; ambient: number; fill: number;
  /** How much light the whole sky gives */
  dome: number;
  /** The light edge on people */
  rim: number;
  /** Street lamps and windows, 0 to 1 */
  lamps: number;
  stars: number;
  /** Dust and mist in the streets, see VapourPass */
  vapour: VapourLook;
  /** Share of the ground that is wet */
  wet: number;
  /** Streaks an anamorphic lens draws from lamps and the sun */
  lens: { strength: number; over: number };
  /** How the film is developed, see GradeEffect */
  grade: GradeLook;
}

const LOOKS: Record<Time, Look> = {
  day: {
    sun: [68, 50, 36], sunColor: 0xffe6c4, sunLevel: 4.5,
    zenith: 0x2f74b8, middle: 0x8dbcd6, horizon: 0xf3cf9d, haze: 0xcfc6b4, fog: 0.0015, cloud: 0xfff4e2, cover: 0.5,
    skyLight: 0xb9c6d2, groundLight: 0xc9a878, hemisphere: 0.4, ambient: 0.1, fill: 0.12, dome: 0.7, rim: 0.4, lamps: 0, stars: 0,
    vapour: { thick: 0.0012, sun: 0xffe6c0, sky: 0x4c4a46, lit: 1, shafts: 0.22 }, wet: 0.12, lens: { strength: 0.1, over: 3.2 },
    grade: { exposure: 1.14, shadows: 0xa6bbd8, lights: 0xffeedd, split: 0.35, colour: 1.14, contrast: 1.12 },
  },
  sunset: {
    sun: [78, 25, 34], sunColor: 0xffb57c, sunLevel: 4.2,
    zenith: 0x35598f, middle: 0xb3a09b, horizon: 0xffa564, haze: 0xc0907f, fog: 0.0017, cloud: 0xffa27a, cover: 0.56,
    skyLight: 0x9fb0cc, groundLight: 0xb89a7c, hemisphere: 0.5, ambient: 0.12, fill: 0.2, dome: 0.8, rim: 0.7, lamps: 0.55, stars: 0.12,
    vapour: { thick: 0.0024, sun: 0xff9a55, sky: 0x33262a, lit: 1.1, shafts: 0.42 }, wet: 0.45, lens: { strength: 0.2, over: 2.2 },
    grade: { exposure: 1.05, shadows: 0x9db0d0, lights: 0xffe2bc, split: 0.35, colour: 1.1, contrast: 1.12 },
  },
  night: {
    sun: [-46, 66, 40], sunColor: 0xb4c6f4, sunLevel: 2,
    zenith: 0x0b0f1c, middle: 0x1c2438, horizon: 0x54434a, haze: 0x2f2b38, fog: 0.0029, cloud: 0x272b3a, cover: 0.57,
    skyLight: 0x8494c4, groundLight: 0x5c5058, hemisphere: 0.85, ambient: 0.3, fill: 0.25, dome: 1.7, rim: 1.3, lamps: 1, stars: 1,
    vapour: { thick: 0.006, sun: 0x8fa4d8, sky: 0x0d1120, lit: 0.3, shafts: 0.12 }, wet: 0.85, lens: { strength: 0.42, over: 1.15 },
    grade: { exposure: 1.1, shadows: 0x7fa0e0, lights: 0xffe2b8, split: 0.35, colour: 1.12, contrast: 1.08 },
  },
};

/** The hour in Amman right now decides */
export function timeInAmman(now = new Date()): Time {
  const hour = Number(new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Amman' }).format(now));
  return hour >= 6 && hour < 16 ? 'day' : hour >= 16 && hour < 19 ? 'sunset' : 'night';
}

/** Paints the sky, the light and the haze for a time of day */
export class TimeOfDay {
  /** Where the light comes from, seen from the rider */
  readonly sunOffset = new THREE.Vector3();
  private _time: Time = 'day';

  /** What hangs in the air at this hour */
  get vapour(): VapourLook { return LOOKS[this._time].vapour; }
  get lens(): { strength: number; over: number } { return LOOKS[this._time].lens; }

  get grade(): GradeLook { return LOOKS[this._time].grade; }

  constructor(private readonly scene: THREE.Scene, private readonly sky: THREE.Mesh, private readonly rig: LightRig, private readonly clouds: CloudDome, private readonly onLamps: (level: number, sunOffset: THREE.Vector3) => void) {
    this.set('day');
  }

  get time(): Time { return this._time; }

  set(choice: TimeChoice): void {
    const time = choice === 'auto' ? timeInAmman() : choice, look = LOOKS[time];
    this._time = time;
    this.sunOffset.set(...look.sun);
    const { sun, fill, hemisphere, ambient } = this.rig;
    sun.color.set(look.sunColor);
    sun.intensity = look.sunLevel;
    hemisphere.color.set(look.skyLight);
    hemisphere.groundColor.set(look.groundLight);
    hemisphere.intensity = look.hemisphere;
    ambient.intensity = look.ambient;
    fill.intensity = look.fill;
    this.scene.environmentIntensity = look.dome;
    rimColor.value.set(look.skyLight);
    rimLevel.value = look.rim;
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.set(look.haze);
    fog.density = look.fog;
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    u.sunDir.value.copy(this.sunOffset).normalize();
    for (const k of ['zenith', 'middle', 'horizon', 'haze', 'cloud'] as const) u[k].value.set(look[k]);
    u.sunColor.value.set(look.sunColor);
    u.stars.value = look.stars;
    wetness.value = look.wet;
    this.clouds.set(this.sunOffset, look.cover);
    nightLevel.value = look.lamps;
    this.onLamps(look.lamps, this.sunOffset);
  }
}
