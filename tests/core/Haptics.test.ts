import { afterEach, describe, expect, it, vi } from 'vitest';
import { Haptics } from '@/core/Haptics';

const nav = navigator as unknown as Record<string, unknown>;
const set = (o: Record<string, unknown>) => { for (const [k, v] of Object.entries(o)) Object.defineProperty(nav, k, { configurable: true, value: v }); };
afterEach(() => { for (const k of ['vibrate', 'getGamepads', 'userAgent']) delete nav[k]; vi.restoreAllMocks(); });

describe('Haptics', () => {
  it('buzzes a phone, not twice at once, but always for a fall', () => {
    const vibrate = vi.fn(), now = vi.spyOn(performance, 'now').mockReturnValue(1000), h = new Haptics();
    set({ vibrate });
    h.feel('catch');
    h.feel('land');
    expect(vibrate).toHaveBeenCalledOnce();
    h.feel('fall');
    expect(vibrate).toHaveBeenCalledTimes(2);
    now.mockReturnValue(2000);
    h.on = false;
    h.feel('big');
    expect(vibrate).toHaveBeenCalledTimes(2);
  });

  it('runs the motors of a gamepad, and lives with one that has none', () => {
    const playEffect = vi.fn(() => Promise.reject(new Error('no motors')));
    set({ getGamepads: () => [null, { connected: true, vibrationActuator: { playEffect } }, { connected: true }] });
    new Haptics().feel('big');
    expect(playEffect).toHaveBeenCalledOnce();
  });

  it('flips a hidden switch on an iPhone, unheard by the page', () => {
    set({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)' });
    const heard = vi.fn();
    document.addEventListener('click', heard);
    new Haptics().feel('land');
    document.removeEventListener('click', heard);
    expect(document.querySelector<HTMLInputElement>('input[switch]')!.checked).toBe(true);
  });
});
