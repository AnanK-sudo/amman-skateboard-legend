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
  it('offers another try and the replay in a fall', () => {
    touch.update({ ...RIDING, riding: false, fallen: true });
    expect(document.querySelector('.touch')!.classList.contains('fallen')).toBe(true);
    for (const [label, code] of [['Again', 'KeyR'], ['Replay', 'KeyP']]) {
      finger('pointerdown', 1, ...middle(label));
      finger('pointerup', 1, ...middle(label));
      expect(pressed).toContain(code);
    }
    touch.update(RIDING);
    expect(document.querySelector('.touch')!.classList.contains('fallen')).toBe(false);
  });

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

  it('picks a flip by the way the thumb flicks, in the air only once it has moved', () => {
    const keys = { isDown: (c: string) => held.has(c), justPressed: () => false, justReleased: () => false }, [x, y] = middle('Flip');
    const way = () => ['KeyW', 'KeyA', 'KeyS', 'KeyD'].filter((k) => touch.tricks(keys).isDown(k)).join();
    finger('pointerdown', 1, x, y);
    expect(held.has('KeyJ')).toBe(true);
    finger('pointermove', 1, x - 14, y + 14);
    expect(way()).toBe('KeyA,KeyS');
    finger('pointerup', 1, x - 14, y + 14);
    touch.update({ ...RIDING, airborne: true });
    expect(way()).toBe('');
    finger('pointerdown', 2, x, y);
    expect(held.has('KeyJ')).toBe(false);
    finger('pointermove', 2, x, y + 20);
    expect([held.has('KeyJ'), way()]).toEqual([true, 'KeyS']);
    // Gone within one frame: the way is still there to be read
    finger('pointerup', 2, x, y + 20);
    expect(way()).toBe('KeyS');
    touch.update({ ...RIDING, airborne: true });
    expect(way()).toBe('');
    pressed = [];
    finger('pointerdown', 3, x, y);
    finger('pointerup', 3, x, y);
    expect(pressed).toEqual(['KeyJ']);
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

  it('turns as much as the thumb leans, and not at all when it only trembles', () => {
    const lean = (x: number, y = 200) => { finger('pointermove', 1, x, y); return touch.steer; };
    finger('pointerdown', 1, 200, 200);
    expect(lean(204)).toBe(0);
    const little = lean(212), half = lean(226), full = lean(250);
    expect(little).toBeGreaterThan(0);
    expect(little).toBeLessThan(0.15);
    expect(half).toBeGreaterThan(little);
    expect(half).toBeLessThan(0.55);
    expect(full).toBe(1);
    expect(lean(150)).toBe(-1);
  });

  it('pushes straight on with a crooked thumb, and goes on pushing while it steers', () => {
    finger('pointerdown', 1, 200, 200);
    finger('pointermove', 1, 211, 160);
    expect(touch.pushes).toBe(true);
    expect(touch.steer).toBe(0);
    finger('pointermove', 1, 235, 175);
    expect(touch.pushes).toBe(true);
    expect(touch.steer).toBeGreaterThan(0.3);
  });

  it('brakes straight down only, and not at once', () => {
    const brakes = () => { touch.update(RIDING); vi.advanceTimersByTime(250); touch.update(RIDING); return touch.brakes; };
    finger('pointerdown', 1, 200, 200);
    finger('pointermove', 1, 235, 230);
    expect(brakes()).toBe(false);
    finger('pointermove', 1, 205, 242);
    touch.update(RIDING);
    expect(touch.brakes).toBe(false);
    expect(brakes()).toBe(true);
  });

  it('keeps a trick plain while steering gently, and takes the side from a firm push', () => {
    const keys = { isDown: (c: string) => held.has(c), justPressed: () => false, justReleased: () => false };
    finger('pointerdown', 1, 200, 200);
    finger('pointermove', 1, 222, 200);
    expect(held.has('KeyD')).toBe(true);
    expect(touch.tricks(keys).isDown('KeyD')).toBe(false);
    finger('pointermove', 1, 240, 200);
    expect(touch.tricks(keys).isDown('KeyD')).toBe(true);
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

describe('Stick settings', () => {
  const steer = (turning: 'calm' | 'normal' | 'sharp', x: number) => {
    touch.turning = turning;
    finger('pointerdown', 1, 150, 200);
    finger('pointermove', 1, 150 + x, 200);
    const s = touch.steer;
    finger('pointerup', 1, 150 + x, 200);
    return s;
  };
  it('turns less when calm and more when sharp, and straight on stays straight', () => {
    for (const x of [20, 48]) {
      expect(steer('calm', x)).toBeLessThan(steer('normal', x));
      expect(steer('normal', x)).toBeLessThan(steer('sharp', x));
    }
    expect(steer('sharp', 4)).toBe(0);
  });
  it('stays where it is when fixed, and counts from its own middle', () => {
    const stick = document.querySelector<HTMLElement>('.touch-stick')!;
    stick.getBoundingClientRect = () => ({ left: 30, top: 200, width: 96, height: 96, right: 126, bottom: 296, x: 30, y: 200, toJSON: () => ({}) });
    touch.fixed = true;
    finger('pointerdown', 1, 118, 248);
    expect(touch.steer).toBeGreaterThan(0.7);
    finger('pointermove', 1, 300, 248);
    expect(stick.style.left).toBe('');
    finger('pointermove', 1, 78, 248);
    expect(touch.steer).toBe(0);
  });
});
