/** What the hand feels */
export type Feel = 'pop' | 'catch' | 'land' | 'heavy' | 'big' | 'fall';

/** Milliseconds on, off, on. And for a gamepad: the heavy motor and the light one, 0 to 1 */
const FEELS: Record<Feel, { buzz: number[]; heavy: number; light: number }> = {
  pop: { buzz: [12], heavy: 0, light: 0.4 },
  catch: { buzz: [18], heavy: 0.1, light: 0.5 },
  land: { buzz: [22], heavy: 0.25, light: 0.3 },
  heavy: { buzz: [38], heavy: 0.55, light: 0.4 },
  big: { buzz: [45, 40, 60], heavy: 0.8, light: 0.6 },
  fall: { buzz: [70, 45, 90], heavy: 1, light: 0.7 },
};
/** Motors need longer than a phone to be felt at all */
const MOTOR = 2.2;
/** Milliseconds between two, or they run into one long buzz. A fall always comes through */
const GAP = 90;

/** iPhones and iPads, which call themselves a Mac */
export const isApplePhone = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);

/**
 * Pops, catches, landings and falls in the hand. Phones with the Vibration API and gamepads feel all of it.
 * Safari has no such API. Up to iOS 26.4 its own switch ticks when a page flips it; from 26.5 only under a real finger, so a landing stays silent there.
 */
export class Haptics {
  on = true;
  private last = -Infinity;
  private tick: HTMLLabelElement | null = null;

  feel(kind: Feel): void {
    const now = performance.now();
    if (!this.on || (kind !== 'fall' && now - this.last < GAP)) return;
    this.last = now;
    const { buzz, heavy, light } = FEELS[kind], long = buzz.reduce((a, b) => a + b, 0);
    for (const pad of navigator.getGamepads?.() ?? []) {
      const motor = pad?.connected ? pad.vibrationActuator : null;
      motor?.playEffect?.('dual-rumble', { duration: long * MOTOR, strongMagnitude: heavy, weakMagnitude: light })?.catch(() => { /* a pad without motors */ });
    }
    if (typeof navigator.vibrate === 'function') navigator.vibrate(buzz);
    else if (isApplePhone()) this.flip();
  }

  /** A switch nobody sees */
  private flip(): void {
    if (!this.tick) {
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.setAttribute('switch', '');
      this.tick = document.createElement('label');
      this.tick.style.display = 'none';
      this.tick.setAttribute('aria-hidden', 'true');
      this.tick.append(box);
      // The game listens for clicks to make its own sounds
      this.tick.addEventListener('click', (e) => e.stopPropagation());
      document.body.append(this.tick);
    }
    this.tick.click();
  }
}
