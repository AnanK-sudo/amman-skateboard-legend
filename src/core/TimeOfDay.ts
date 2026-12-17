import * as THREE from 'three';
import { nightLevel } from '@/shaders/night';
import type { LightRig } from './environment';

export type Time = 'day' | 'sunset' | 'night';
export type TimeChoice = Time | 'auto';

interface Look {
  /** Towards the sun, or the moon */
  sun: [number, number, number];
  sunColor: number; sunLevel: number;
  zenith: number; middle: number; horizon: number; haze: number;
  fog: number;
  cloud: number;
  skyLight: number; groundLight: number; hemisphere: number; ambient: number; fill: number;
  /** Street lamps and windows, 0 to 1 */
  lamps: number;
  stars: number;
}

const LOOKS: Record<Time, Look> = {
  day: {
    sun: [60, 58, 34], sunColor: 0xffe0b0, sunLevel: 2.5,
    zenith: 0x2f74b8, middle: 0x8dbcd6, horizon: 0xf3cf9d, haze: 0xe2bd8e, fog: 0.0026, cloud: 0xfff4e2,
    skyLight: 0x9cc4ea, groundLight: 0xc9a878, hemisphere: 0.9, ambient: 0.35, fill: 0.3, lamps: 0, stars: 0,
  },
  sunset: {
    sun: [78, 25, 34], sunColor: 0xff9a52, sunLevel: 2.6,
    zenith: 0x2c3f86, middle: 0xa98aa2, horizon: 0xffa564, haze: 0xd98a62, fog: 0.0032, cloud: 0xffa27a,
    skyLight: 0x8f86c8, groundLight: 0xc08060, hemisphere: 0.95, ambient: 0.34, fill: 0.35, lamps: 0.55, stars: 0.12,
  },
  night: {
    sun: [-46, 66, 40], sunColor: 0x9db9ff, sunLevel: 0.95,
    zenith: 0x060a1f, middle: 0x141d40, horizon: 0x4a3a4c, haze: 0x2c2838, fog: 0.0036, cloud: 0x343a5c,
    skyLight: 0x6f86cc, groundLight: 0x4a4258, hemisphere: 0.85, ambient: 0.3, fill: 0.25, lamps: 1, stars: 1,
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

  constructor(private readonly scene: THREE.Scene, private readonly sky: THREE.Mesh, private readonly rig: LightRig, private readonly onLamps: (level: number) => void) {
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
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.set(look.haze);
    fog.density = look.fog;
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    u.sunDir.value.copy(this.sunOffset).normalize();
    for (const k of ['zenith', 'middle', 'horizon', 'haze', 'cloud'] as const) u[k].value.set(look[k]);
    u.sunColor.value.set(look.sunColor);
    u.stars.value = look.stars;
    nightLevel.value = look.lamps;
    this.onLamps(look.lamps);
  }
}
