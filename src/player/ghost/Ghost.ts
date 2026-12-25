import type * as THREE from 'three';
import type { SkaterAnimState } from '../SkaterModel';
import { GhostLine } from '@/ui/GhostLine';
import { GhostPlayer, type FreshRider } from './GhostPlayer';
import { GhostRecorder } from './GhostRecorder';
import { GhostStore } from './GhostStore';

/** Your best run in each zone, riding beside you: writes down every run, plays back the best one, and says who leads */
export class Ghost {
  private readonly recorder = new GhostRecorder();
  private readonly store = new GhostStore();
  private readonly line = new GhostLine();
  readonly player: GhostPlayer;
  private zone = '';
  private time = 0;
  private racing = false;

  /** `on`: whether the player wants to see it. A run is written down either way */
  constructor(scene: THREE.Scene, fresh: FreshRider, private readonly on: () => boolean) {
    this.player = new GhostPlayer(scene, fresh);
  }

  /** With the clock of the run. `best` is the record of the zone, which can be older than any ghost */
  start(zone: string, origin: { x: number; y: number; z: number }, skin: string, stance: string, best: number): void {
    this.zone = zone;
    this.time = 0;
    this.recorder.start(origin, skin, stance);
    const run = this.store.load(zone);
    this.racing = run !== null;
    this.player.start(run, origin);
    this.line.start(run !== null && run.score >= best ? 'your best' : 'your ghost');
  }

  /** The rider is put somewhere else: a retry, or another part of town */
  cut(): void { this.recorder.cut(); }

  /** One frame of a run, in seconds of its clock, after the rider is drawn */
  update(delta: number, look: SkaterAnimState, score: number, eye: THREE.Vector3): void {
    this.time += delta;
    this.recorder.record(this.time, look, score);
    if (!this.racing || !this.on()) { this.hide(); return; }
    this.player.update(this.time, delta, eye, look.feet);
    this.line.update(delta, score - this.player.scoreAt(this.time));
  }

  /** The run is over: this one is the ghost from now on if it scored more. True when it did */
  finish(score: number): boolean {
    this.hide();
    const run = this.recorder.finish(score);
    return run !== null && this.store.offer(this.zone, run);
  }

  hide(): void {
    this.player.hide();
    this.line.hide();
  }
}
