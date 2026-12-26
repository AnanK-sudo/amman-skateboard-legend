import * as THREE from 'three';
import type { Place } from '@/world/streets';
import { ahead, route } from '@/world/streets';
import { CARTS, COFFEE_STOPS, type Cart } from '@/world/coffeeStops';
import { paperCup } from '@/world/objects/CoffeeCart';
import { CoffeeHud, jd } from '@/ui/CoffeeHud';
import { CoffeeShift, REACH, type ShiftResult } from './CoffeeShift';

export interface CoffeeHooks {
  tag: (text: string, tone: 'gold' | 'green' | 'plain', seconds: number) => void;
  say: (text: string, big: boolean) => void;
  sound: (kind: 'order' | 'delivered' | 'spill' | 'tick') => void;
  /** The way there on the map; an empty one takes it off */
  way: (points: Place[]) => void;
  /** A tray was handed over */
  delivered: (d: { hot: boolean; full: boolean; count: number }) => void;
  /** Whether the rider has the bag on */
  bag: (on: boolean) => void;
  /** How high the ground is there */
  ground: (at: Place) => number;
  /** Nothing solid between the two */
  clear: (a: Place, b: Place) => boolean;
}

/** How near the cart a shift can be started from */
const AT_CART = 2.6;
/** Seconds between two looks for the way */
const LOOK = 0.4;
/** Nearer than this, and with nothing between, the way is straight on */
const IN_SIGHT = 60;
/** A corner this near is as good as turned */
const CORNER = 3;
/** The clock waits this long for the first push, metres and seconds */
const READ = { metres: 1, seconds: 6 };
/** Seconds the card shows what a delivery brought */
const NEWS = 3;
const BEAM = 46;

/** Fades from solid at its foot to nothing */
function fade(): THREE.DataTexture {
  const n = 64, data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) data.set([255, 255, 255, Math.round(255 * (1 - i / (n - 1)) ** 1.6)], i * 4);
  const map = new THREE.DataTexture(data, 1, n);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** A ring on the ground, a light standing in it that is seen over the roofs, and a cup */
class Marker {
  readonly group = new THREE.Group();
  private readonly cup = paperCup();
  private readonly ring: THREE.Mesh;
  private readonly beams: { mat: THREE.MeshBasicMaterial; opacity: number }[] = [];
  private time = 0;

  constructor(radius: number, color: number, beam: number) {
    const map = fade(), look = { color, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide };
    this.ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.22, radius, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...look, opacity: 0.95 }));
    this.ring.position.y = 0.06;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.9, 48, 1, true).translate(0, 0.45, 0), new THREE.MeshBasicMaterial({ ...look, map, opacity: 0.6 }));
    this.group.add(this.ring, skirt, this.cup);
    this.cup.scale.setScalar(0.62);
    if (beam > 0) for (const [through, opacity] of [[false, 0.6], [true, 0.22]] as const) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, beam, 18, 1, true).translate(0, beam / 2, 0), new THREE.MeshBasicMaterial({ ...look, map, opacity, depthTest: !through }));
      m.renderOrder = 5;
      this.beams.push({ mat: m.material, opacity });
      this.group.add(m);
    }
    this.group.traverse((o) => { o.castShadow = false; });
  }

  /** away: how far off the rider is. The cup makes room for whoever stands under it */
  update(dt: number, away: number): void {
    this.time += dt;
    this.cup.scale.setScalar(0.62 * Math.max(0.001, Math.min(1, (away - 1.6) / 2)));
    // Close up the ring says enough, and the light would stand in the way
    for (const { mat, opacity } of this.beams) mat.opacity = opacity * Math.max(0.12, Math.min(1, (away - 6) / 22));
    this.cup.position.y = 1.7 + Math.sin(this.time * 2.6) * 0.14;
    this.cup.rotation.y = this.time * 1.6;
    this.ring.scale.setScalar(1 + 0.05 * Math.sin(this.time * 5));
  }
}

/** Coffee shifts put into the world: the carts to start at, the customer's marker, the way there on the map and the order on the HUD */
export class CoffeeLayer {
  readonly shift: CoffeeShift;
  private readonly hud = new CoffeeHud();
  private readonly goal = new Marker(REACH, 0xff6b35, BEAM);
  private readonly stands: Marker[];
  private points: Place[] = [];
  private look = 0;
  private waiting = 0;
  private from: Place = { x: 0, z: 0 };
  private news = '';
  private newsFor = 0;

  constructor(scene: THREE.Scene, private readonly hooks: CoffeeHooks, random?: () => number) {
    this.shift = new CoffeeShift(COFFEE_STOPS, random);
    this.stands = CARTS.map(({ stand }) => { const m = new Marker(1.5, 0xffc83d, 0); m.group.position.set(stand.x, 0, stand.z); return m; });
    this.goal.group.visible = false;
    scene.add(this.goal.group, ...this.stands.map((s) => s.group));
  }

  /** The cart the rider stands at, if any */
  cartAt(at: Place): Cart | null { return this.shift.active ? null : CARTS.find(({ stand }) => Math.hypot(at.x - stand.x, at.z - stand.z) < AT_CART) ?? null; }

  start(at: Place): void {
    this.shift.start(at);
    this.hooks.bag(true);
    this.hooks.tag('Follow the arrow. Deliveries add time', 'gold', 4.5);
    this.waiting = READ.seconds;
    this.from = { x: at.x, z: at.z };
    this.newsFor = 0;
    this.ordered();
  }

  /** Which way the first leg goes, radians */
  heading(at: Place): number {
    const next = ahead(this.way(at), CORNER);
    return Math.atan2(next.x - at.x, next.z - at.z);
  }

  /** Called off, or handed in */
  end(): ShiftResult {
    const r = this.shift.finish();
    this.goal.group.visible = false;
    this.hud.show(null);
    this.hooks.way([]);
    this.hooks.bag(false);
    return r;
  }

  spill(): void {
    const s = this.shift.spill();
    if (!s) return;
    this.hooks.sound('spill');
    this.hooks.tag(`${s.late ? `Last cup saved, ${s.late} seconds lost` : `One cup spilled, ${s.cups} left`}${s.tips ? `. ${jd(s.tips)} in tips gone` : ''}`, 'plain', 2.5);
  }

  combo(score: number): void {
    const { tip, time } = this.shift.combo(score);
    if (tip > 0) this.tell(`Tip ${jd(tip)}${time ? `, +${time} s` : ''}`);
  }

  private tell(text: string): void { this.news = text; this.newsFor = NEWS; }

  /** facing: the way the camera looks, radians. towed: a car does the work, and the coffee stays hot */
  update(dt: number, at: Place, facing: number, towed: boolean): void {
    for (const [i, s] of this.stands.entries()) {
      s.group.visible = !this.shift.active;
      const away = Math.hypot(CARTS[i].stand.x - at.x, CARTS[i].stand.z - at.z);
      if (away < 60) s.update(dt, away);
    }
    if (!this.shift.active) return;
    this.goal.update(dt, Math.hypot(this.goal.group.position.x - at.x, this.goal.group.position.z - at.z));
    const before = Math.ceil(this.shift.timeLeft);
    if (this.waiting > 0) this.waiting = Math.hypot(at.x - this.from.x, at.z - this.from.z) > READ.metres ? 0 : this.waiting - dt;
    else this.shift.tick(dt, towed);
    this.newsFor -= dt;
    if (this.shift.timeLeft < 10 && Math.ceil(this.shift.timeLeft) < before) this.hooks.sound('tick');
    const done = this.shift.reach(at);
    if (done) {
      const { deliveries } = this.shift.current;
      this.hooks.say(`${jd(done.fare + done.tips)}${done.hot ? ', still hot' : ''}`, false);
      this.tell(`+${Math.round(done.time)} seconds`);
      this.hooks.sound('delivered');
      this.hooks.delivered({ hot: done.hot, full: done.cups === 4, count: deliveries });
      this.ordered();
    }
    this.look -= dt;
    if (this.look <= 0) this.find(at);
    const o = this.shift.order!, next = ahead([at, ...this.points.slice(1)], CORNER), way = Math.atan2(next.x - at.x, next.z - at.z);
    let metres = 0;
    [at, ...this.points.slice(1)].reduce((a, b) => { metres += Math.hypot(a.x - b.x, a.z - b.z); return b; });
    this.hud.show({ name: o.to.name, metres, turn: facing - way, cups: o.cups, heat: this.shift.heat, earned: this.shift.current.earned, deliveries: this.shift.current.deliveries, tips: o.tips, news: this.newsFor > 0 ? this.news : '' });
  }

  private find(at: Place): void {
    this.look = LOOK;
    this.points = this.way(at);
    this.hooks.way(this.points);
  }

  private way(at: Place): Place[] {
    const { to } = this.shift.order!;
    return Math.hypot(at.x - to.x, at.z - to.z) < IN_SIGHT && this.hooks.clear(at, to) ? [at, to] : this.cut(route(at, to).points);
  }

  /** Corners that can be seen past are left out */
  private cut(points: Place[]): Place[] {
    const [at, ...rest] = points;
    while (rest.length > 1 && Math.hypot(rest[1].x - at.x, rest[1].z - at.z) < IN_SIGHT && this.hooks.clear(at, rest[1])) rest.shift();
    return [at, ...rest];
  }

  private ordered(): void {
    const { to } = this.shift.order!;
    this.goal.group.position.set(to.x, this.hooks.ground(to), to.z);
    this.goal.group.visible = true;
    this.look = 0;
    this.hooks.sound('order');
  }
}
