import type { Skater } from '../Skater';
import type { TrickSystem } from '../TrickSystem';
import type { Traffic } from '@/world/traffic/Traffic';
import { NearMiss, type PassKind } from './NearMiss';
import { BrushPast } from './BrushPast';
import { Skitch, type Clear, type TowKeys } from './Skitch';

/** ids are what goals count; every pass is also a near miss */
const PASSES: Record<PassKind, { id: string; name: string }> = {
  side: { id: 'near_miss', name: 'Mirror Check' },
  front: { id: 'near_miss_front', name: 'Right of Way' },
  thread: { id: 'near_miss_thread', name: 'Third Lane' },
};
const BRUSH = { id: 'brush_past', name: 'Afwan' };
const TOW = { id: 'skitch', name: 'Fare Dodge', points: 250 };
/** The same ride, on from a stop */
const NEXT_STOP = { id: 'skitch_on', name: 'Next Stop', points: 150 };
/** Held on all the way into another part of town */
const LIFT = { id: 'skitch_lift', points: 400 };
const CORNER = { id: 'skitch_corner', name: 'Round the Block', points: 400 };

/** What happened this step, for sounds, words and falls */
export interface CityStep { grabbed: boolean; slung: boolean; lost: boolean; /** A pass was paid: the combo stays open */ passed: boolean }

/** Everything the traffic and the people pay for: puts the rider where the bumper is, and the tricks in the combo */
export class CityTricks {
  /** Set once the city has loaded */
  traffic: Traffic | null = null;
  private readonly misses = new NearMiss();
  private readonly brushes = new BrushPast();
  private readonly skitch = new Skitch();

  constructor(private readonly skater: Skater, private readonly tricks: Pick<TrickSystem, 'landTrick' | 'extend' | 'comboActive'>, private readonly clear?: Clear) {}

  get needle(): number | null { return this.skitch.needle; }
  get linking(): boolean { return this.skitch.linking; }
  get inReach(): boolean { return this.skitch.inReach; }

  /** One step of riding, after the skater has moved. keys.hold: F, with no rail under the board. people: in world space */
  ride(dt: number, keys: TowKeys, settled: boolean, people: readonly { x: number; y: number; z: number }[]): CityStep {
    const step: CityStep = { grabbed: false, slung: false, lost: false, passed: false };
    const { skater, traffic } = this;
    if (traffic) {
      this.tow(dt, keys, settled, traffic, step);
      const f = skater.feet;
      const passer = skater.towing || step.lost ? null : { x: f.x, z: f.z, feetY: f.y, yaw: skater.yaw, speed: skater.speed };
      for (const { kind, points } of this.misses.update(dt, passer, traffic.vehicles)) {
        const { id, name } = PASSES[kind];
        this.tricks.landTrick(id, { name, points, extraIds: kind === 'side' ? [] : ['near_miss'] });
        step.passed = true;
      }
    }
    const f = skater.feet, brushed = this.brushes.update(dt, skater.towing ? null : { x: f.x, y: f.y, z: f.z, speed: skater.speed }, people);
    if (brushed > 0) { this.tricks.landTrick(BRUSH.id, { name: BRUSH.name, points: brushed }); step.passed = true; }
    return step;
  }

  /** The rider came into another part of town: a trick, if behind a vehicle */
  arrived(name: string): void {
    if (this.skitch.active) this.tricks.landTrick(LIFT.id, { name: `Lift to ${name}`, points: LIFT.points });
  }

  /** A vehicle shoved the rider */
  touched(): void { this.misses.touched(); }

  /** The game stands still, or somebody else moves the rider: hands off the bumper */
  letGo(): void {
    this.skitch.letGo(this.traffic);
    this.skater.endTow();
  }

  /** Fell, or was moved */
  forget(): void {
    this.letGo();
    this.misses.forget();
    this.brushes.forget();
  }

  private tow(dt: number, keys: TowKeys, settled: boolean, traffic: Traffic, step: CityStep): void {
    const { skater, skitch } = this, f = skater.feet;
    // Something else put the rider down in the meantime
    if (skitch.active && !skater.towing) skitch.letGo(traffic);
    const car = skitch.vehicle;
    skitch.rider = skater.rider;
    const s = skitch.update(dt, { x: f.x, z: f.z, feetY: f.y, yaw: skater.yaw, speed: skater.speed, ready: settled && skater.isGrounded && !skater.onRamp && skater.grindType === null }, keys, traffic, this.clear);
    if (s.state === 'towed') {
      if (s.grabbed) { skater.startTow(); step.grabbed = true; }
      skater.followTow(s.at, s.at.yaw, s.at.speed);
      // First, so the metres go to the trick before and a new one is announced at its own price
      if (this.tricks.comboActive) this.tricks.extend(s.earned);
      if (s.started === 'first') this.tricks.landTrick(TOW.id, TOW);
      else if (s.started) this.tricks.landTrick(NEXT_STOP.id, NEXT_STOP);
      if (s.corner) this.tricks.landTrick(CORNER.id, CORNER);
      return;
    }
    if (s.state === 'free') return;
    // The one just held is no near miss
    if (car) this.misses.spend(car);
    if (s.state === 'lost') { step.lost = true; return; }
    skater.endTow(s.boost);
    step.slung = s.boost > 0;
  }
}
