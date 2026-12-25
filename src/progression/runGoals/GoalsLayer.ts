import * as THREE from 'three';
import type { LandedTrick } from '@/player/TrickSystem';
import { SKINS } from '@/player/skins';
import { Collectibles, type PickupSpot } from '@/progression/Collectibles';
import { GoalsHud } from '@/ui/GoalsHud';
import type { MapSpot } from '@/ui/Minimap';
import { SPOTS, type SpotDef } from '@/world/spots';
import { ZONE_GOALS } from '@/world/zones/layouts/goals';
import type { GoalsSave } from './goalsSave';
import { LetterHunt, WORD, WORD_POINTS } from './LetterHunt';
import { letterModel, tapeModel } from './models';
import { SpotBattles } from './SpotBattles';

/** What the layer needs of a loaded zone */
export interface GoalRegion { zone: { config: { id: string } }; root: THREE.Scene; offset: THREE.Vector3 }

export interface GoalsHooks {
  /** Something to keep changed */
  save: () => void;
  tag: (text: string, tone: 'gold' | 'green', seconds: number) => void;
  sound: (kind: 'letter' | 'word' | 'tape' | 'spot') => void;
  /** Where something was picked up, in the world */
  burst: (at: THREE.Vector3) => void;
  /** The whole word */
  pay: (points: number) => void;
  /** What the minimap shows */
  spots: (list: MapSpot[]) => void;
}

const LETTER = /^letter-(\d)$/;
const riderName = (id: string) => SKINS.find((s) => s.id === id)?.name ?? id;

/** Letters and the tape in a run, spots outside one: the rules put into the world, the HUD and the map */
export class GoalsLayer {
  readonly hunt: LetterHunt;
  readonly spots: SpotBattles;
  private readonly hud = new GoalsHud();
  private pieces: Collectibles | null = null;
  private region: GoalRegion | null = null;
  private readonly models = new Map<string, THREE.Object3D>();
  private readonly local = new THREE.Vector3();

  constructor(private readonly save: GoalsSave, private readonly regions: GoalRegion[], private readonly hooks: GoalsHooks) {
    this.hunt = new LetterHunt(save);
    this.spots = new SpotBattles(save.spots);
    this.showSpots();
  }

  /** The clock starts: five letters go up in this zone, and its tape if it is still lost */
  startRun(zone: string): void {
    this.endRun();
    const goals = ZONE_GOALS[zone];
    this.region = this.regions.find((r) => r.zone.config.id === zone) ?? null;
    if (!goals || !this.region) return;
    this.hunt.start(zone);
    const points: PickupSpot[] = goals.letters.map((p, i) => ({ ...p, key: `letter-${i}`, id: `letter-${i}` }));
    if (this.hunt.tapeLost(zone)) points.push({ x: goals.tape.x, y: goals.tape.y, z: goals.tape.z, key: 'tape', id: zone });
    this.pieces = new Collectibles({ instance: (id) => this.model(id) }, new Set(), null);
    this.pieces.spawn(this.region.root, points);
    this.spots.drop();
    this.hud.setLetters(this.hunt.slots);
    this.hud.setSpot(null);
    this.hooks.spots([]);
  }

  /** Over, or called off */
  endRun(): void {
    if (this.hunt.zoneId === null) return;
    this.hunt.end();
    this.pieces?.clear();
    this.pieces = null;
    this.hud.setLetters(null);
    this.showSpots();
  }

  /** The clock ran out on this score */
  finishRun(zone: string, score: number): void {
    if (this.hunt.finished(zone, score)) this.hooks.save();
    this.endRun();
  }

  /** at: the middle of the rider in the world. riding: on the board, in that zone */
  update(delta: number, at: THREE.Vector3, zone: string, riding: boolean): void {
    if (this.pieces && this.region) {
      const key = this.pieces.update(delta, this.local.copy(at).sub(this.region.offset));
      if (key) this.take(key, at);
      return;
    }
    const spot = riding ? this.spotUnder(at, zone) : null;
    this.hud.setSpot(spot && {
      name: spot.name, holder: this.spots.owned(spot) ? null : riderName(spot.holder),
      target: Math.max(spot.score, this.spots.bestAt(spot)), now: this.spots.running(spot),
    });
  }

  /** A trick was landed, or a grind or a manual begun, there */
  landed(trick: LandedTrick, at: THREE.Vector3, zone: string): void {
    if (this.hunt.zoneId === null) this.spots.land(this.spotUnder(at, zone), trick);
  }

  banked(): void {
    const won = this.spots.bank();
    for (const { spot, score, kind } of won) {
      const n = score.toLocaleString('en');
      this.hooks.tag(kind === 'taken' ? `${spot.name} is yours: ${n}` : `Your best at ${spot.name}: ${n}`, 'gold', 3);
    }
    if (!won.length) return;
    this.hooks.sound('spot');
    this.hooks.save();
    this.showSpots();
  }

  dropped(): void { this.spots.drop(); }

  /** Built once and hung up again every run */
  private model(id: string): THREE.Object3D {
    let m = this.models.get(id);
    if (!m) this.models.set(id, m = LETTER.test(id) ? letterModel(WORD[Number(LETTER.exec(id)![1])]) : tapeModel(ZONE_GOALS[id].tape.label));
    return m;
  }

  private spotUnder(at: THREE.Vector3, zone: string): SpotDef | null {
    const region = this.regions.find((r) => r.zone.config.id === zone);
    return region ? this.spots.at(zone, at.x - region.offset.x, at.z - region.offset.z) : null;
  }

  private take(key: string, at: THREE.Vector3): void {
    const letter = LETTER.exec(key), found = letter ? this.hunt.letter(Number(letter[1])) : this.hunt.tape();
    if (!found) return;
    this.hooks.burst(at);
    if (found.kind === 'tape') {
      this.hooks.sound('tape');
      this.hooks.tag(`Lost tape: ${ZONE_GOALS[this.hunt.zoneId!].tape.title}`, 'gold', 3);
      this.hooks.save();
      return;
    }
    this.hud.setLetters(this.hunt.slots);
    this.hooks.sound(found.word ? 'word' : 'letter');
    if (!found.word) return;
    this.hooks.pay(WORD_POINTS);
    if (!found.first) return;
    this.hooks.tag(`Goal done: ${WORD.join('-')}`, 'green', 3);
    this.hooks.save();
  }

  private showSpots(): void {
    this.hooks.spots(SPOTS.flatMap((s) => {
      const o = this.regions.find((r) => r.zone.config.id === s.zone)?.offset;
      return o ? [{ x0: s.area[0] + o.x, x1: s.area[1] + o.x, z0: s.area[2] + o.z, z1: s.area[3] + o.z, owned: this.spots.owned(s) }] : [];
    }));
  }
}
