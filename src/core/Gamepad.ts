/** Standard pad layout. Playing and menus share one path: a button press is a key press */
const PLAY: Record<number, string> = {
  0: 'Space', 1: 'KeyL', 2: 'KeyJ', 3: 'KeyF', 4: 'KeyQ', 5: 'KeyE', 6: 'KeyK', 7: 'ShiftLeft', 8: 'KeyR', 9: 'Escape',
  10: 'KeyC', 11: 'Enter', 12: 'KeyW', 13: 'KeyS', 14: 'KeyA', 15: 'KeyD',
};
const MENU: Record<number, string> = { 0: 'Enter', 1: 'Escape', 9: 'Escape', 12: 'KeyW', 13: 'KeyS', 14: 'KeyA', 15: 'KeyD' };

const STICK = 0.45;
const DEAD = 0.18;

/** How gently turning starts */
const CURVE = 1.4;
/** What the buttons are called, for the keys they stand for */
const XBOX = { Space: 'A', L: 'B', J: 'X', F: 'Y', Q: 'LB', E: 'RB', K: 'LT', Shift: 'RT', R: 'View', P: 'Y', Enter: 'R3', C: 'L3', W: '\u2191', S: '\u2193', A: '\u2190', D: '\u2192' };
const SONY = { ...XBOX, Space: '\u2715', L: '\u25cb', J: '\u25a1', F: '\u25b3', P: '\u25b3', Q: 'L1', E: 'R1', K: 'L2', Shift: 'R2', R: 'Create' };

const held = new Set<string>();

/** Presses or lets go of a key for the game and the screens, as if it were typed */
export function setKey(code: string, down: boolean): void {
  if (held.has(code) === down) return;
  if (down) held.add(code);
  else held.delete(code);
  document.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, cancelable: true }));
}

export function releaseKeys(): void { for (const code of [...held]) setKey(code, false); }

export class GamepadInput {
  /** Right stick, -1 to 1 */
  readonly look = { x: 0, y: 0 };
  /** Left stick, -1 to 1 each way, y up; null while the player is on the keyboard */
  stick: { x: number; y: number } | null = null;
  /** Set while the rider lies there: then the grind button shows the fall again */
  fallen = false;
  /** Told when the player changes between keyboard and gamepad: what the keys are called now, null for their own names */
  onSwitch: (names: Record<string, string> | null) => void = () => {};
  private mine = new Set<string>();
  private wasMenu = false;

  constructor() { document.addEventListener('keydown', (e) => { if (e.isTrusted) this.leave(); }); }

  /** How hard to turn, right above 0. Undefined while the player is on the keyboard */
  get steer(): number | undefined {
    if (!this.stick) return undefined;
    const { x } = this.stick;
    return Math.sign(x) * Math.abs(x) ** CURVE;
  }

  private leave(): void {
    if (!this.stick) return;
    this.stick = null;
    this.onSwitch(null);
  }

  /** Every frame, menus included */
  poll(menu: boolean): void {
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard');
    this.look.x = this.look.y = 0;
    if (!pad) this.leave();
    if (!pad && this.mine.size === 0) return;
    const now = new Set<string>();
    if (pad) {
      const map = menu ? MENU : PLAY;
      pad.buttons.forEach((b, i) => { if (map[i] && (b.pressed || b.value > 0.4)) now.add(!menu && this.fallen && i === 3 ? 'KeyP' : map[i]); });
      const [x = 0, y = 0, rx = 0, ry = 0] = pad.axes;
      if (x < -STICK) now.add('KeyA');
      if (x > STICK) now.add('KeyD');
      if (y < -STICK) now.add('KeyW');
      if (y > STICK) now.add('KeyS');
      if (!this.stick && (now.size > 0 || Math.hypot(rx, ry) > STICK)) { this.stick = { x: 0, y: 0 }; this.onSwitch(/054c|dualsense|dualshock|playstation/i.test(pad.id ?? '') ? SONY : XBOX); }
      if (this.stick) {
        // The cross of buttons counts as all the way
        const far = Math.hypot(x, y), out = far > DEAD ? Math.min(1, (far - DEAD) / (0.95 - DEAD)) / far : 0, on = (i: number) => (pad.buttons[i]?.pressed ? 1 : 0);
        this.stick.x = on(15) - on(14) || x * out;
        this.stick.y = on(12) - on(13) || -y * out;
      }
      this.look.x = Math.abs(rx) > DEAD ? rx : 0;
      this.look.y = Math.abs(ry) > DEAD ? ry : 0;
    }
    // A button held while a screen opens or closes must be let go before it means anything there
    if (menu !== this.wasMenu) { this.wasMenu = menu; this.stale = now; }
    for (const c of [...this.stale]) if (!now.has(c)) this.stale.delete(c);
    for (const c of this.stale) now.delete(c);
    for (const c of this.mine) if (!now.has(c)) setKey(c, false);
    for (const c of now) if (!this.mine.has(c)) setKey(c, true);
    this.mine = now;
  }
  private stale = new Set<string>();

  static get connected(): boolean { return !!navigator.getGamepads?.().some((p) => p?.mapping === 'standard'); }
}
