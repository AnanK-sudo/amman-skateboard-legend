import { afterEach, describe, expect, it, vi } from 'vitest';
import { GamepadInput, releaseKeys } from '@/core/Gamepad';

const nav = navigator as unknown as Record<string, unknown>;
const buttons = (...on: number[]) => Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i), value: on.includes(i) ? 1 : 0 }));
const plug = (axes: number[], on: number[] = [], id = 'Xbox') => { nav.getGamepads = () => [{ connected: true, mapping: 'standard', id, axes, buttons: buttons(...on) }]; };
afterEach(() => { releaseKeys(); delete nav.getGamepads; });

describe('GamepadInput', () => {
  it('leaves steering to the keys until the gamepad is used', () => {
    const pad = new GamepadInput();
    plug([0.05, 0, 0, 0]);
    pad.poll(false);
    expect(pad.steer).toBeUndefined();
  });

  it('steers by how far the stick is over', () => {
    const pad = new GamepadInput(), at = (x: number) => { plug([x, 0, 0, 0]); pad.poll(false); return pad.steer!; };
    expect(at(1)).toBeCloseTo(1);
    expect(at(0.5)).toBeGreaterThan(0.15);
    expect(at(0.5)).toBeLessThan(0.5);
    expect(at(-1)).toBeCloseTo(-1);
    expect(Math.abs(at(0.1))).toBe(0);
  });

  it('turns all the way with the cross of buttons', () => {
    const pad = new GamepadInput();
    plug([0, 0, 0, 0], [15]);
    pad.poll(false);
    expect(pad.steer).toBe(1);
  });

  it('calls the keys by the buttons of the pad in use, and by their own names once it is gone', () => {
    const pad = new GamepadInput();
    pad.onSwitch = vi.fn();
    plug([0, 0, 0, 0], [0], 'DualSense Wireless Controller');
    pad.poll(false);
    expect(pad.onSwitch).toHaveBeenLastCalledWith(expect.objectContaining({ J: '\u25a1' }));
    nav.getGamepads = () => [];
    pad.poll(false);
    expect(pad.onSwitch).toHaveBeenLastCalledWith(null);
    expect(pad.steer).toBeUndefined();
  });

  it('shows a fall again with the grind button, only while the rider lies there', () => {
    const pad = new GamepadInput(), down: string[] = [], hear = (e: KeyboardEvent) => down.push(e.code);
    document.addEventListener('keydown', hear);
    plug([0, 0, 0, 0], [3]); pad.poll(false);
    plug([0, 0, 0, 0]); pad.poll(false);
    pad.fallen = true;
    plug([0, 0, 0, 0], [3]); pad.poll(false);
    document.removeEventListener('keydown', hear);
    expect(down).toEqual(['KeyF', 'KeyP']);
  });
});
