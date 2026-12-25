/** Standard pad layout. Playing and menus share one path: a button press is a key press */
const PLAY: Record<number, string> = {
  0: 'Space', 1: 'KeyL', 2: 'KeyJ', 3: 'KeyF', 4: 'KeyQ', 5: 'KeyE', 6: 'KeyK', 7: 'ShiftLeft', 8: 'KeyR', 9: 'Escape',
  10: 'KeyC', 11: 'KeyV', 12: 'KeyW', 13: 'KeyS', 14: 'KeyA', 15: 'KeyD',
};
const MENU: Record<number, string> = { 0: 'Enter', 1: 'Escape', 9: 'Escape', 12: 'KeyW', 13: 'KeyS', 14: 'KeyA', 15: 'KeyD' };

const STICK = 0.45;
const DEAD = 0.18;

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
  private mine = new Set<string>();
  private wasMenu = false;

  /** Every frame, menus included */
  poll(menu: boolean): void {
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard');
    this.look.x = this.look.y = 0;
    if (!pad && this.mine.size === 0) return;
    const now = new Set<string>();
    if (pad) {
      const map = menu ? MENU : PLAY;
      pad.buttons.forEach((b, i) => { if (map[i] && (b.pressed || b.value > 0.4)) now.add(map[i]); });
      const [x = 0, y = 0, rx = 0, ry = 0] = pad.axes;
      if (x < -STICK) now.add('KeyA');
      if (x > STICK) now.add('KeyD');
      if (y < -STICK) now.add('KeyW');
      if (y > STICK) now.add('KeyS');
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
