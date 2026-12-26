import { setKey } from '@/core/Gamepad';
import { el } from './dom';

const STICK_REACH = 46;
const STICK_ON = 0.4;

/** label, key, right and bottom offsets in px, small */
const BUTTONS: [string, string, number, number, boolean][] = [
  ['Jump', 'Space', 24, 30, false], ['Flip', 'KeyJ', 104, 22, false], ['Grab', 'KeyL', 34, 110, false], ['Grind', 'KeyF', 112, 102, false],
  ['Move', 'KeyK', 190, 66, false], ['Manual', 'ShiftLeft', 188, 4, true], ['Spin L', 'KeyQ', 120, 186, true], ['Spin R', 'KeyE', 50, 192, true],
  ['Cruise', 'KeyC', 196, 150, true],
];

export const isTouch = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;

/** Stick and buttons for phones. They press the same keys a keyboard would */
export class TouchControls {
  private readonly root = el('div.touch');

  private readonly reset = el('button.small', { type: 'button', onclick: () => { setKey('KeyR', true); setKey('KeyR', false); } }, 'Reset');

  constructor() {
    const knob = el('i'), stick = el('div.touch-stick', null, knob);
    const aim = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / STICK_REACH, y = (e.clientY - r.top - r.height / 2) / STICK_REACH;
      const len = Math.max(1, Math.hypot(x, y));
      x /= len; y /= len;
      knob.style.translate = `${x * STICK_REACH}px ${y * STICK_REACH}px`;
      setKey('KeyA', x < -STICK_ON); setKey('KeyD', x > STICK_ON); setKey('KeyW', y < -STICK_ON); setKey('KeyS', y > STICK_ON);
    };
    stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); aim(e); });
    stick.addEventListener('pointermove', (e) => { if (stick.hasPointerCapture(e.pointerId)) aim(e); });
    const rest = () => { knob.style.translate = ''; for (const k of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) setKey(k, false); };
    stick.addEventListener('pointerup', rest);
    stick.addEventListener('pointercancel', rest);

    const buttons = BUTTONS.map(([label, code, right, bottom, small]) => {
      const b = el('button', { type: 'button' }, label);
      if (small) b.classList.add('small');
      b.style.right = `calc(2vw + ${right}px)`;
      b.style.bottom = `calc(4vh + ${bottom}px)`;
      const set = (down: boolean) => { setKey(code, down); b.classList.toggle('on', down); };
      b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); set(true); });
      b.addEventListener('pointerup', () => set(false));
      b.addEventListener('pointercancel', () => set(false));
      return b;
    });
    const pause = el('button.small', { type: 'button', onclick: () => { setKey('Escape', true); setKey('Escape', false); } }, 'Pause');
    pause.style.cssText = 'left: 50%; translate: -50%; top: 10px;';
    this.reset.style.cssText = 'left: 50%; translate: 40px; top: 10px;';
    this.reset.hidden = true;
    this.root.append(stick, ...buttons, pause, this.reset);
    document.body.append(el('div.turn-phone', null, el('i'), 'Turn your phone sideways'));
    this.root.hidden = true;
    document.body.append(this.root);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** The way back onto the board after a fall */
  setReset(on: boolean): void { if (this.reset.hidden === on) this.reset.hidden = !on; }

  setVisible(on: boolean): void { this.root.hidden = !on; this.root.style.display = on ? '' : 'none'; }
}
