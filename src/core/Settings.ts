import type { TimeChoice } from './TimeOfDay';
import type { CameraView } from '@/player/cameraViews';

export type Quality = 'auto' | 'high' | 'medium' | 'low';

/** How sharply the stick on a phone turns */
export type Turning = 'calm' | 'normal' | 'sharp';

export type CameraHeight = 'low' | 'normal' | 'high';
/** Radians each adds to how steeply the camera looks down */
export const HEIGHTS: Record<CameraHeight, number> = { low: -0.1, normal: 0, high: 0.15 };

export interface SettingsData {
  time: TimeChoice;
  /** 0 to 1 */
  sound: number;
  music: number;
  quality: Quality;
  view: CameraView;
  /** 0 for none, 1 in full */
  shake: number;
  /** Degrees added to the lens of every view */
  wide: number;
  /** How far the camera looks down from behind the rider */
  height: CameraHeight;
  /** The camera swings round, comes close and drops low to show tricks. Off: it stays behind, and only tips down for a landing */
  trickCamera: boolean;
  /** The street smears past at speed */
  blur: boolean;
  /** Slow motion, freezes and the big-move camera */
  slowMotion: boolean;
  hints: boolean;
  /** Phones and gamepads shake with pops, landings and falls */
  vibration: boolean;
  /** Ride against the best run of the zone */
  ghost: boolean;
  turning: Turning;
  /** The stick stays in its corner. Off: it comes up under the thumb */
  stickFixed: boolean;
  /** Phones: a nudge towards the rail ahead, and along walls */
  steerHelp: boolean;
  /** Records the riding, to keep the best combo as a video. Off until its cost is known on real devices */
  clips: boolean;
}

const KEY = 'anan_skate_settings';
const DEFAULTS: SettingsData = { time: 'auto', sound: 0.8, music: 0.5, quality: 'auto', view: 'close', shake: 1, wide: 0, height: 'normal', trickCamera: true, blur: true, slowMotion: true, hints: true, vibration: true, ghost: true, turning: 'normal', stickFixed: false, steerHelp: true, clips: false };

/** Player preferences, saved as they change */
export class Settings {
  private data: SettingsData;
  private listeners: ((s: SettingsData) => void)[] = [];

  constructor() {
    let saved: Partial<SettingsData> = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SettingsData>; } catch { /* a broken save means defaults */ }
    // It was on or off before it had strengths
    if (typeof (saved.shake as unknown) === 'boolean') saved.shake = saved.shake ? 1 : 0;
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.data = { ...DEFAULTS, ...(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? { blur: false } : {}), ...(calm ? { shake: 0, blur: false, slowMotion: false, trickCamera: false } : {}), ...saved };
  }

  get values(): Readonly<SettingsData> { return this.data; }

  set<K extends keyof SettingsData>(key: K, value: SettingsData[K]): void {
    this.data = { ...this.data, [key]: value };
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private windows may refuse; the change still applies */ }
    for (const l of this.listeners) l(this.data);
  }

  /** Called now and on every change */
  onChange(listener: (s: SettingsData) => void): void {
    this.listeners.push(listener);
    listener(this.data);
  }
}
