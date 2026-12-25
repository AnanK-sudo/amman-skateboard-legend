import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as THREE from 'three';
import { GoalsLayer } from '@/progression/runGoals/GoalsLayer';
import { readGoals } from '@/progression/runGoals/goalsSave';
import { WORD_POINTS } from '@/progression/runGoals/LetterHunt';
import { ZONE_GOALS } from '@/world/zones/layouts/goals';
import { SPOTS } from '@/world/spots';

function setup() {
  document.body.innerHTML = '<div id="hud"><div class="hud-top"></div></div>';
  const regions = ['skate_park', 'street', 'old_amman'].map((id, i) => ({ zone: { config: { id } }, root: new THREE.Scene(), offset: new THREE.Vector3(i * 200, 0, 7) }));
  const hooks = { save: vi.fn(), tag: vi.fn(), sound: vi.fn(), burst: vi.fn(), pay: vi.fn(), spots: vi.fn() };
  const save = readGoals(null), layer = new GoalsLayer(save, regions, hooks), street = regions[1];
  const go = (p: { x: number; y: number; z: number }) => layer.update(0.016, new THREE.Vector3(p.x, p.y, p.z).add(street.offset), 'street', true);
  const letters = document.querySelector<HTMLElement>('.hud-letters')!, spot = document.querySelector<HTMLElement>('.hud-spot')!;
  return { layer, save, hooks, street, regions, go, letters, spot };
}

describe('GoalsLayer', () => {
  beforeEach(() => document.body.replaceChildren());

  it('hangs letters and a tape only in a run, and only in its zone', () => {
    const { layer, regions, letters } = setup(), hung = () => regions.map((r) => r.root.children.length);
    expect(hung()).toEqual([0, 0, 0]);
    expect(letters.hidden).toBe(true);
    layer.startRun('street');
    expect(hung()).toEqual([0, 6, 0]);
    expect(letters.hidden).toBe(false);
    layer.startRun('street');
    expect(hung()).toEqual([0, 6, 0]);
    layer.endRun();
    expect(hung()).toEqual([0, 0, 0]);
    expect(letters.hidden).toBe(true);
  });

  it('pays for the whole word, every run, and saves the goal once', () => {
    const { layer, go, hooks, save } = setup();
    for (const times of [1, 2]) {
      layer.startRun('street');
      ZONE_GOALS.street.letters.forEach(go);
      expect(hooks.pay).toHaveBeenCalledTimes(times);
      expect(hooks.pay).toHaveBeenLastCalledWith(WORD_POINTS);
      expect(hooks.save).toHaveBeenCalledTimes(1);
      layer.endRun();
    }
    expect(save.letters).toEqual(['street']);
    expect(hooks.burst).toHaveBeenCalledTimes(10);
  });

  it('a tape once found does not come back', () => {
    const { layer, go, street, save } = setup();
    layer.startRun('street');
    go(ZONE_GOALS.street.tape);
    expect(save.tapes).toEqual(['street']);
    layer.startRun('street');
    expect(street.root.children).toHaveLength(5);
  });

  it('names the spot under the rider while free skating, and never in a run', () => {
    const { layer, go, spot, hooks } = setup(), eight = SPOTS.find((s) => s.id === 'street-eight')!, on = { x: 12, y: 0.9, z: 0 };
    go({ x: 60, y: 0.9, z: 0 });
    expect(spot.hidden).toBe(true);
    go(on);
    expect(spot.hidden).toBe(false);
    expect(spot.textContent).toContain(eight.name);
    expect(spot.textContent).toContain(eight.score.toLocaleString('en'));
    layer.startRun('street');
    go(on);
    expect(spot.hidden).toBe(true);
    expect(hooks.spots).toHaveBeenLastCalledWith([]);
    // Tricks in a run belong to the run
    layer.landed({ ids: ['kickflip'], name: 'Kickflip', points: 90000, stale: false }, new THREE.Vector3(212, 0.9, 7), 'street');
    layer.endRun();
    layer.banked();
    expect(hooks.tag).not.toHaveBeenCalled();
  });

  it('a spot won is saved and turns on the map', () => {
    const { layer, hooks, save } = setup();
    layer.landed({ ids: ['kickflip'], name: 'Kickflip', points: 90000, stale: false }, new THREE.Vector3(212, 0.9, 7), 'street');
    layer.banked();
    expect(save.spots).toEqual({ 'street-eight': 90000 });
    expect(hooks.save).toHaveBeenCalledTimes(1);
    expect(hooks.spots.mock.lastCall![0].filter((s: { owned: boolean }) => s.owned)).toHaveLength(1);
  });
});
