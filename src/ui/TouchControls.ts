import { setKey } from '@/core/Gamepad';
import type { Turning } from '@/core/Settings';
import type { Keys } from '@/player/tricks/TrickInput';
import { el } from './dom';

/** Pixels from the middle of the stick to full tilt, some 8 mm */
const STICK_REACH = 48;
/** The middle comes along with a thumb this many times further out, sideways and up apart, so the way back is never long */
const FOLLOW = 1.2;
/** Steering: pixels to the side that do nothing, and how much wider that gets for each pixel up */
const STEER_DEAD = 5, STEER_CONE = 0.2;
/** How gently turning starts, and how much of it full tilt gives */
const TURNING: Record<Turning, { curve: number; most: number }> = { calm: { curve: 1.6, most: 0.8 }, normal: { curve: 1.3, most: 1 }, sharp: { curve: 1.1, most: 1.25 } };
/** Pixels up that push, and under which it stops */
const PUSH_ON = 13, PUSH_OFF = 9;
/** Down counts as the brake this far out, and this near straight down in degrees; once braking it may wander */
const BRAKE_TILT = 0.6, BRAKE_CONE = 32, BRAKE_KEEP = 80;
/** A thumb that lands by the edge of the screen has this much room at least */
const LEAST_REACH = 18;
/** Pixels before a walker goes anywhere */
const WALK_DEAD = 8;
/** Tilt to the side that picks a trick. Less is only steering */
const SIDE_TRICK = 0.6;
/** Tilt at which it starts to count, and under which it stops */
const STICK_ON = 0.35, STICK_OFF = 0.25;
/** Edges between straight up, up and to the side, to the side, down and to the side, straight down. Degrees from up */
const SECTORS = [34, 62, 118, 148] as const;
/** The tilt must go this far past an edge to change its mind */
const SECTOR_KEEP = 5;
/** The left part of the screen belongs to the stick */
const STICK_ZONE = 0.38;
/** A thumb this near a button, in pixels, means it */
const NEAR = 11;
/** A push up this recent is a direction for a trick. Held longer it is only pushing along */
const FLICK = 350;
/** Held to the side this long in the air it spins; shorter, it only picks a trick */
const SPIN_AFTER = 90;
/** Milliseconds from letting go of jump until the board is off the ground */
const POP = 60;
/** Down has to be held this long with no button before it brakes: shorter, it picks a trick */
const BRAKE_AFTER = 200;
/** A finger that moved less than this, for less time than this, tapped */
const TAP_MOVE = 10, TAP_TIME = 300;

/** A thumb that moves this far on Flip or Grab, in pixels, picks the trick that way, as on a real board */
const FLICK_PICK = 15;
/** In the air those two wait this long to see whether the thumb moves */
const FLICK_WAIT = 80;
const FLICKED = new Set(['KeyJ', 'KeyL', 'KeyK']);
/** Eight ways, from straight up and round to the right */
const WAYS = [['KeyW'], ['KeyW', 'KeyD'], ['KeyD'], ['KeyS', 'KeyD'], ['KeyS'], ['KeyS', 'KeyA'], ['KeyA'], ['KeyW', 'KeyA']];

interface Pad { label: string; code: string; /** Middle, from the bottom right corner */ right: number; bottom: number; r: number }

/** The four that every trick needs in a ring round the thumb, the other two further in */
const PADS: Pad[] = [
  { label: 'Jump', code: 'Space', right: 46, bottom: 46, r: 31 },
  { label: 'Flip', code: 'KeyJ', right: 114, bottom: 36, r: 27 },
  { label: 'Grab', code: 'KeyL', right: 36, bottom: 116, r: 27 },
  { label: 'Grind', code: 'KeyF', right: 100, bottom: 100, r: 27 },
  { label: 'Manual', code: 'ShiftLeft', right: 173, bottom: 40, r: 22 },
  { label: 'Move', code: 'KeyK', right: 160, bottom: 98, r: 22 },
];

const STICK_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];

type Button = { node: HTMLButtonElement; code: string | null; r: number; tap?: () => void };
type Finger =
  | { on: 'stick' }
  | { on: 'pad'; button: Button; /** Where a thumb on Flip or Grab came down, and whether the key waits for its way */ from?: { x: number; y: number }; waits?: number; flicked?: boolean }
  | { on: 'tap'; button: Button }
  | { on: 'view'; x: number; y: number; fromX: number; fromY: number; at: number };

export const isTouch = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;

/** What the stick says, x to the right and y down, both -1 to 1, as the keys it holds. was: what it held before */
export function stickKeys(x: number, y: number, was: ReadonlySet<string>): Set<string> {
  const tilt = Math.hypot(x, y), keys = new Set<string>();
  if (tilt < (was.size ? STICK_OFF : STICK_ON)) return keys;
  const angle = Math.atan2(Math.abs(x), -y) * 180 / Math.PI;
  const up = was.has('KeyW'), down = was.has('KeyS'), side = was.has('KeyA') || was.has('KeyD');
  const old = !was.size ? -1 : up ? (side ? 1 : 0) : down ? (side ? 3 : 4) : 2;
  let now = SECTORS.findIndex((edge) => angle < edge);
  if (now < 0) now = SECTORS.length;
  if (old >= 0 && now !== old && Math.abs(angle - SECTORS[Math.min(now, old)]) < SECTOR_KEEP && Math.abs(now - old) === 1) now = old;
  if (now < 2) keys.add('KeyW');
  if (now > 2) keys.add('KeyS');
  if (now > 0 && now < 4) keys.add(x < 0 ? 'KeyA' : 'KeyD');
  return keys;
}

export interface TouchState {
  riding: boolean;
  walking: boolean;
  /** Down for long enough to have seen it */
  fallen?: boolean;
  airborne: boolean;
  /** A signature move is waiting */
  special: boolean;
}

/**
 * Stick and buttons for phones. They press the same keys a keyboard would.
 * One layer takes every finger, so none reaches the page: it cannot zoom, scroll or select while playing.
 */
export class TouchControls {
  private readonly root = el('div.touch');
  private readonly knob = el('i');
  private readonly stick = el('div.touch-stick', null, this.knob);
  private readonly buttons: Button[];
  private readonly move: Button;
  private readonly board: Button;
  private readonly fingers = new Map<number, Finger>();
  /** Middle of the stick under the thumb */
  private middle = { x: 0, y: 0 };
  private stickHeld = new Set<string>();
  private upSince = -Infinity;
  /** Down with nothing else going on since then */
  private downSince = Infinity;
  private sideSince = 0;
  private airborne = false;
  /** Up, and sideways, were let go or pressed anew since the wheels left the ground */
  private airUp = false;
  private airSide = false;
  /** From the settings */
  turning: Turning = 'normal';
  fixed = false;
  private look = { x: 0, y: 0 };
  private late = 0;
  /** The way the thumb on Flip or Grab went */
  private flick: ReadonlySet<string> | null = null;
  get flicking(): boolean { return this.flick !== null; }
  /** Full tilt: on foot that is running */
  far = false;
  /** How far the stick is pushed to the side, -1 left to 1 right */
  private tilt = 0;
  private sideways = 0;
  /** Up is pushing along, whatever the steering */
  pushes = false;
  private down = false;
  /** Where a walker goes: x right, y forward, one long. null stands */
  walk: { x: number; y: number } | null = null;

  constructor(cb: { onBoard: () => void }) {
    const pads = PADS.map((p): Button => {
      const node = this.button(p.label, 'pad', p.r);
      node.style.right = `calc(var(--safe-r) + ${p.right - p.r}px)`;
      node.style.bottom = `calc(var(--safe-b) + ${p.bottom - p.r}px)`;
      return { node, code: p.code, r: p.r };
    });
    this.move = pads.find((p) => p.code === 'KeyK')!;
    const pause = this.button('', 'pause', 18);
    pause.setAttribute('aria-label', 'Pause');
    this.board = { node: this.button('Get on', 'board', 38), code: null, r: 38, tap: cb.onBoard };
    const key = (code: string) => () => { setKey(code, true); setKey(code, false); };
    const again: Button = { node: this.button('Again', 'again', 38), code: null, r: 38, tap: key('KeyR') };
    const replay: Button = { node: this.button('Replay', 'replay', 29), code: null, r: 29, tap: key('KeyP') };
    this.buttons = [...pads, this.board, again, replay, { node: pause, code: null, r: 18, tap: () => { setKey('Escape', true); setKey('Escape', false); } }];
    this.root.append(this.stick, ...this.buttons.map((b) => b.node));
    document.body.append(el('div.turn-phone', null, el('i'), 'Turn your phone sideways'), this.root);

    this.root.addEventListener('pointerdown', this.onDown);
    this.root.addEventListener('pointermove', this.onMove);
    for (const kind of ['pointerup', 'pointercancel'] as const) this.root.addEventListener(kind, this.onUp);
    // No made-up click after a touch: it would press whatever menu has just opened under the finger
    this.root.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.setVisible(false);
    this.setWalking(false);
  }

  private button(label: string, kind: string, r: number): HTMLButtonElement {
    const node = el(`button.touch-${kind}` as 'button', { type: 'button', tabIndex: -1 }, label);
    node.style.width = node.style.height = `${r * 2}px`;
    return node;
  }

  /** The button under a finger, or the closest one it nearly hit */
  private hit(x: number, y: number): Button | null {
    let best: Button | null = null, least = NEAR;
    for (const b of this.buttons) {
      const r = b.node.getBoundingClientRect();
      if (r.width === 0) continue;
      const d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) - r.width / 2;
      if (d < least) { best = b; least = d; }
    }
    return best;
  }

  private onDown = (e: PointerEvent): void => {
    try { this.root.setPointerCapture(e.pointerId); } catch { /* already up again */ }
    const { clientX: x, clientY: y } = e, button = this.hit(x, y);
    if (button?.tap) {
      this.fingers.set(e.pointerId, { on: 'tap', button });
      button.node.classList.add('on');
    } else if (button) {
      const f: Finger = { on: 'pad', button };
      this.fingers.set(e.pointerId, f);
      if (FLICKED.has(button.code!)) f.from = { x, y };
      // On the ground Flip charges from the first moment; anything else is thrown at once, so it waits for its way
      if (f.from && (this.airborne || button.code !== 'KeyJ')) {
        button.node.classList.add('on');
        f.waits = window.setTimeout(() => { f.waits = undefined; this.press(button, true); }, FLICK_WAIT);
      } else this.press(button, true);
    } else if (x < window.innerWidth * STICK_ZONE && ![...this.fingers.values()].some((f) => f.on === 'stick')) {
      this.fingers.set(e.pointerId, { on: 'stick' });
      const home = this.stick.getBoundingClientRect();
      this.middle = this.fixed ? { x: home.left + home.width / 2, y: home.top + home.height / 2 } : { x, y };
      this.stick.classList.add('on');
      if (!this.fixed) {
        this.stick.style.left = `${x}px`;
        this.stick.style.top = `${y}px`;
      }
      this.aim(x, y);
    } else this.fingers.set(e.pointerId, { on: 'view', x, y, fromX: x, fromY: y, at: e.timeStamp });
  };

  private onMove = (e: PointerEvent): void => {
    const f = this.fingers.get(e.pointerId), { clientX: x, clientY: y } = e;
    if (!f) return;
    if (f.on === 'stick') this.aim(x, y);
    else if (f.on === 'pad') {
      if (f.from) {
        const dx = x - f.from.x, dy = y - f.from.y;
        if (Math.hypot(dx, dy) >= FLICK_PICK) {
          f.flicked = true;
          this.flick = new Set(WAYS[(Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) % 8]);
          if (f.waits !== undefined) { clearTimeout(f.waits); f.waits = undefined; this.press(f.button, true); }
        }
        return;
      }
      // A thumb slides from one button to the next: jump into flip is one stroke
      const next = this.hit(x, y);
      if (!next || next === f.button || next.tap) return;
      const popped = f.button.code === 'Space';
      this.press(f.button, false);
      f.button = next;
      next.node.classList.add('on');
      // Letting go of jump is the jump: the trick counts once the wheels are up
      if (popped) this.late = window.setTimeout(() => this.press(next, f.button === next && this.fingers.get(e.pointerId) === f, true), POP);
      else this.press(next, true);
    } else if (f.on === 'view') {
      this.look.x += x - f.x;
      this.look.y += y - f.y;
      f.x = x;
      f.y = y;
    }
  };

  private onUp = (e: PointerEvent): void => {
    const f = this.fingers.get(e.pointerId);
    this.fingers.delete(e.pointerId);
    if (!f) return;
    if (f.on === 'stick') this.rest();
    else if (f.on === 'pad') {
      // Gone before the wait was over: a tap
      if (f.waits !== undefined) { clearTimeout(f.waits); this.press(f.button, true); }
      this.press(f.button, false);
    } else if (f.on === 'tap') {
      f.button.node.classList.remove('on');
      if (e.type === 'pointerup' && this.hit(e.clientX, e.clientY) === f.button) f.button.tap!();
    } else if (e.type === 'pointerup' && e.timeStamp - f.at < TAP_TIME && Math.hypot(e.clientX - f.fromX, e.clientY - f.fromY) < TAP_MOVE) this.tapHud(e.clientX, e.clientY);
  };

  /** The combo banks when tapped, and an offer is taken */
  private tapHud(x: number, y: number): void {
    const on = [...document.querySelectorAll('#hud .hud-combo:not([hidden]), #hud .hud-prompt.offer:not([hidden])')].some((n) => {
      const r = n.getBoundingClientRect();
      return x > r.left - NEAR && x < r.right + NEAR && y > r.top - NEAR && y < r.bottom + NEAR;
    });
    if (on) { setKey('Enter', true); setKey('Enter', false); }
  }

  /** tap: with the finger gone already, the key still goes down for a moment */
  private press(b: Button, down: boolean, tap = false): void {
    b.node.classList.toggle('on', down);
    if (tap && !down) { setKey(b.code!, true); window.setTimeout(() => setKey(b.code!, false), POP); return; }
    setKey(b.code!, down);
  }

  private aim(px: number, py: number): void {
    const far = STICK_REACH * FOLLOW, m = this.middle;
    const mx = Math.min(Math.max(m.x, px - far), px + far), my = Math.min(Math.max(m.y, py - far), py + far);
    if (!this.fixed && (mx !== m.x || my !== m.y)) {
      this.middle = { x: mx, y: my };
      this.stick.style.left = `${mx}px`;
      this.stick.style.top = `${my}px`;
    }
    const dx = px - this.middle.x, dy = py - this.middle.y;
    this.lean(dx, dy);
    let x = dx / STICK_REACH, y = dy / STICK_REACH;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    this.knob.style.translate = `${x * STICK_REACH}px ${y * STICK_REACH}px`;
    this.far = len > 0.85;
    this.hold(stickKeys(x, y, this.stickHeld));
  }

  /** What riding and walking read, in pixels from the middle: how much, not only which way */
  private lean(dx: number, dy: number): void {
    const room = (space: number) => Math.max(LEAST_REACH, Math.min(STICK_REACH, space));
    const reach = dx < 0 ? room(this.middle.x - 6) : STICK_REACH, dead = STEER_DEAD + STEER_CONE * Math.max(0, -dy);
    const { curve, most } = TURNING[this.turning];
    this.tilt = Math.sign(dx) * most * Math.min(1, Math.max(0, (Math.abs(dx) - dead) / (reach - dead))) ** curve;
    this.sideways = Math.abs(dx) / reach;
    this.pushes = dy < -(this.pushes ? PUSH_OFF : PUSH_ON);
    const fromDown = Math.abs(Math.atan2(dx, dy)) * 180 / Math.PI;
    this.down = this.down ? dy > 6 && fromDown < BRAKE_KEEP : dy > room(window.innerHeight - this.middle.y - 6) * BRAKE_TILT && fromDown < BRAKE_CONE;
    const len = Math.hypot(dx, dy);
    this.walk = len < WALK_DEAD ? null : { x: dx / len, y: -dy / len };
  }

  /** How hard to turn, 1 or so at full tilt, left below 0. A push that spins the rider in the air does not bend the way they fly */
  get steer(): number { return this.airborne && this.airSide ? 0 : this.tilt; }

  private hold(keys: Set<string>): void {
    const now = performance.now(), side = (k: Set<string>) => (k.has('KeyA') ? 1 : k.has('KeyD') ? -1 : 0);
    if (keys.has('KeyW') && !this.stickHeld.has('KeyW')) { this.upSince = now; this.airUp = this.airborne; }
    if (side(keys) !== side(this.stickHeld)) { this.sideSince = now; this.airSide = this.airborne; }
    this.stickHeld = keys;
    for (const k of STICK_KEYS) setKey(k, keys.has(k));
  }

  private rest(): void {
    this.knob.style.translate = '';
    this.stick.classList.remove('on');
    this.stick.style.left = this.stick.style.top = '';
    this.far = this.pushes = this.down = false;
    this.tilt = this.sideways = 0;
    this.walk = null;
    this.hold(new Set());
  }

  /** Every frame while playing */
  update(s: TouchState): void {
    if (s.airborne !== this.airborne) {
      this.airborne = s.airborne;
      this.airUp = this.airSide = false;
    }
    // A push to the side made in the air turns the rider. One held since before is only steering
    const spin = s.riding && s.airborne && this.airSide && performance.now() - this.sideSince > SPIN_AFTER;
    setKey('KeyQ', spin && this.stickHeld.has('KeyA'));
    setKey('KeyE', spin && this.stickHeld.has('KeyD'));
    if (!this.down || s.airborne || [...this.fingers.values()].some((f) => f.on === 'pad')) this.downSince = Infinity;
    else this.downSince = Math.min(this.downSince, performance.now());
    this.setWalking(!s.riding, s.walking);
    this.root.classList.toggle('fallen', s.fallen === true);
    this.move.node.classList.toggle('ready', s.special);
    // Read by now, this frame
    if (this.flick && ![...this.fingers.values()].some((f) => f.on === 'pad' && f.flicked)) this.flick = null;
  }

  /** Down is the brake, not the way to a trick */
  get brakes(): boolean { return performance.now() - this.downSince > BRAKE_AFTER; }

  /** On foot there is one thing to do: get back on */
  private setWalking(on: boolean, can = false): void {
    this.root.classList.toggle('on-foot', on);
    this.root.classList.toggle('can-board', can);
  }

  /** The keys as tricks should read them: up only counts as a direction when it was flicked, not while pushing along, and the sides when pushed well over, not while steering */
  tricks(k: Keys): Keys {
    const { flick } = this;
    if (flick) return { isDown: (code) => (STICK_KEYS.includes(code) ? flick.has(code) : k.isDown(code)), justPressed: (code) => k.justPressed(code), justReleased: (code) => k.justReleased(code) };
    const flicked = this.airUp || performance.now() - this.upSince < FLICK;
    return {
      isDown: (code) => k.isDown(code) && (code !== 'KeyW' || flicked) && (this.sideways >= SIDE_TRICK || (code !== 'KeyA' && code !== 'KeyD')),
      justPressed: (code) => k.justPressed(code),
      justReleased: (code) => k.justReleased(code),
    };
  }

  /** Pixels a finger dragged over the open picture since the last call; null when none is there */
  takeLook(): { x: number; y: number } | null {
    const { look } = this;
    this.look = { x: 0, y: 0 };
    return [...this.fingers.values()].some((f) => f.on === 'view') ? look : null;
  }

  setVisible(on: boolean): void {
    this.root.hidden = !on;
    this.root.style.display = on ? '' : 'none';
    if (on) return;
    // Fingers still down when a menu opens let go here
    for (const f of this.fingers.values()) {
      if (f.on === 'pad') { clearTimeout(f.waits); this.press(f.button, false); }
      if (f.on === 'tap') f.button.node.classList.remove('on');
    }
    this.fingers.clear();
    clearTimeout(this.late);
    this.flick = null;
    this.rest();
    setKey('KeyQ', false);
    setKey('KeyE', false);
  }
}
