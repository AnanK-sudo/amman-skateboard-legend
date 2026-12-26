import type { CloudDome } from '@/shaders/clouds';
import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { TimeOfDay, timeInAmman } from '@/core/TimeOfDay';
import { createLightRig, createSky } from '@/core/environment';
import { nightLevel } from '@/shaders/night';

describe('time of day', () => {
  it.each([['2026-12-17T09:00:00Z', 'day'], ['2026-12-17T14:30:00Z', 'sunset'], ['2026-12-17T20:00:00Z', 'night'], ['2026-12-17T22:30:00Z', 'night']])('%s in Amman is %s', (at, time) => {
    expect(timeInAmman(new Date(at))).toBe(time);
  });

  it('lights the lamps after dark and puts them out again', () => {
    const scene = new THREE.Scene(), levels: number[] = [], clouds = { uniforms: {}, set: vi.fn() } as unknown as CloudDome, sky = createSky(scene, clouds);
    const t = new TimeOfDay(scene, sky, createLightRig(scene), clouds, (l) => levels.push(l));
    t.set('night');
    expect(t.time).toBe('night');
    expect(nightLevel.value).toBe(1);
    t.set('day');
    expect(nightLevel.value).toBe(0);
    expect(levels).toEqual([0, 1, 0]);
    expect(t.sunOffset.y).toBeGreaterThan(0);
  });
});
