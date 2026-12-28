import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TouchControls, stickKeys } from '@/ui/TouchControls';

const held = new Set<string>();
const onKey = (e: Event) => { const { code, type } = e as KeyboardEvent; if (type === 'keydown') { held.add(code); pressed.push(code); } else held.delete(code); };
let pressed: string[] = [];
let touch: TouchControls;
const onBoard = vi.fn();

/** jsdom lays nothing out: the buttons stand in a row along the bottom, 100 apart */
function place(): void {
  document.querySelectorAll<HTMLElement>('.touch button').forEach((b, i) => {
    b.getBoundingClientRect = () => ({ left: 500 + i * 100, top: 300, width: 54, height: 54, right: 554 + i * 100, bottom: 354, x: 0, y: 0, toJSON: () => ({}) });
  });
}
const middle = (label: string): [number, number] => {
  const r = [...document.querySelectorAll<HTMLElement>('.touch button')].find((b) => b.textContent === label || b.getAttribute('aria-label') === label)!.getBoundingClientRect();
  return [r.left + 27, r.top + 27];
};
function finger(type: string, id: number, x: number, y: number): void {
  const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true });
  Object.defineProperty(e, 'pointerId', { value: id });
  document.querySelector('.touch')!.dispatchEvent(e);
}
const RIDING = { riding: true, walking: false, airborne: false, special: false };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  document.body.innerHTML = '<div id="hud"></div>';
  held.clear();
  pressed = [];
  onBoard.mockClear();
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKey);
  touch = new TouchControls({ onBoard });
  touch.setVisible(true);
  place();
});
afterEach(() => {
  touch.setVisible(false);
  document.removeEventListener('keydown', onKey);
  document.removeEventListener('keyup', onKey);
  vi.useRealTimers();
});

describe('stickKeys', () => {
  const keys = (deg: number, was: string[] = []) => [...stickKeys(Math.sin(deg * Math.PI / 180), -Math.cos(deg * Math.PI / 180), new Set(was))].sort().join();
  it('pushes straight on with a thumb that is a little crooked', () => {
    expect(keys(0)).toBe('KeyW');
    expect(keys(28)).toBe('KeyW');
    expect(keys(-28)).toBe('KeyW');
    expect(keys(48)).toBe('KeyD,KeyW');
    expect(keys(-90)).toBe('KeyA');
    expect(keys(135)).toBe('KeyD,KeyS');
    expect(keys(180)).toBe('KeyS');
  });
  it('does not flicker on an edge, or in the middle', () => {
    expect(keys(36, ['KeyW'])).toBe('KeyW');
    expect(keys(42, ['KeyW'])).toBe('KeyD,KeyW');
    expect(stickKeys(0, -0.3, new Set()).size).toBe(0);
    expect(stickKeys(0, -0.3, new Set(['KeyW'])).size).toBe(1);
  });
});

describe('TouchControls', () => {
  it('has the stick wherever the left thumb lands', () => {
    finger('pointerdown', 1, 200, 120);
    expect(held.size).toBe(0);
    finger('pointermove', 1, 200, 85);
    expect([...held]).toEqual(['KeyW']);
    finger('pointerup', 1, 200, 85);
    expect(held.size).toBe(0);
  });

  it('pauses and gets back on the board while the other thumb holds the stick', () => {
    finger('pointerdown', 1, 200, 200);
    finger('pointermove', 1, 200, 160);
    finger('pointerdown', 2, ...middle('Pause'));
    expect(pressed).not.toContain('Escape');
    finger('pointerup', 2, ...middle('Pause'));
    expect(pressed).toContain('Escape');
    finger('pointerdown', 3, ...middle('Get on'));
    finger('pointerup', 3, ...middle('Get on'));
    expect(onBoard).toHaveBeenCalledOnce();
  });

  it('goes from jump into a flip in one stroke, the flip once the jump is under way', () => {
    finger('pointerdown', 1, ...middle('Jump'));
    expect([...held]).toEqual(['Space']);
    finger('pointermove', 1, ...middle('Flip'));
    expect(held.has('Space')).toBe(false);
    expect(held.has('KeyJ')).toBe(false);
    vi.advanceTimersByTime(80);
    expect(held.has('KeyJ')).toBe(true);
    finger('pointerup', 1, ...middle('Flip'));
    expect(held.size).toBe(0);
  });

  it('does not lose a flip lifted before the jump was under way', () => {
    finger('pointerdown', 1, ...middle('Jump'));
    finger('pointermove', 1, ...middle('Flip'));
    finger('pointerup', 1, ...middle('Flip'));
    vi.advanceTimersByTime(200);
    expect(pressed).toContain('KeyJ');
    expect(held.size).toBe(0);
  });

  it('spins from a push to the side made in the air, not from steering held since the ground', () => {
    finger('pointerdown', 1, 200, 200);
    finger('pointermove', 1, 160, 200);
    touch.update({ ...RIDING, airborne: true });
    vi.advanceTimersByTime(200);
    touch.update({ ...RIDING, airborne: true });
    expect(held.has('KeyQ')).toBe(false);
    finger('pointermove', 1, 200, 200);
    finger('pointermove', 1, 160, 200);
    vi.advanceTimersByTime(200);
    touch.update({ ...RIDING, airborne: true });
    expect(held.has('KeyQ')).toBe(true);
    touch.update(RIDING);
    expect(held.has('KeyQ')).toBe(false);
  });

  it('reads up as a direction only when it was flicked', () => {
    const keys = { isDown: (c: string) => held.has(c), justPressed: () => false, justReleased: () => false };
    finger('pointerdown', 1, 200, 200);
    finger('pointermove', 1, 200, 160);
    expect(touch.tricks(keys).isDown('KeyW')).toBe(true);
    vi.advanceTimersByTime(500);
    expect(touch.tricks(keys).isDown('KeyW')).toBe(false);
    expect(held.has('KeyW')).toBe(true);
  });

  it('lets go of everything when a menu opens', () => {
    finger('pointerdown', 1, 200, 200);
    finger('pointermove', 1, 200, 160);
    finger('pointerdown', 2, ...middle('Grind'));
    expect([...held].sort()).toEqual(['KeyF', 'KeyW']);
    touch.setVisible(false);
    expect(held.size).toBe(0);
    expect(document.querySelectorAll('.touch .on')).toHaveLength(0);
  });
});
