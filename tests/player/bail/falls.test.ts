import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { FALLS, GETUPS, bailDuration, getupDuration, pickFall, sampleFall, sampleGetup, type FallId, type FallKey, type SampledKey } from '@/player/bail/falls';

const IDS = Object.keys(FALLS) as FallId[];
const turnOf = (k: FallKey) => new THREE.Quaternion().setFromEuler(
  new THREE.Euler(...(k.turn.map(THREE.MathUtils.degToRad) as [number, number, number]), 'YXZ'));
const lastOf = (keys: FallKey[]) => keys[keys.length - 1];
const chest = (id: FallId) => new THREE.Vector3(0, 0, 1).applyQuaternion(sampleFall(id, 1, 1).turn);
const torsoUp = (id: FallId) => new THREE.Vector3(0, 1, 0).applyQuaternion(sampleFall(id, 1, 1).turn);

function expectSame(a: SampledKey, b: SampledKey): void {
  expect(a.hip.distanceTo(b.hip)).toBeLessThan(1e-6);
  expect(a.turn.angleTo(b.turn)).toBeLessThan(1e-3);
  for (const i of [0, 1]) {
    expect(a.hands[i].distanceTo(b.hands[i])).toBeLessThan(1e-6);
    expect(a.feet[i].distanceTo(b.feet[i])).toBeLessThan(1e-6);
  }
  expect(a.joints).toEqual(b.joints);
}

describe('pickFall', () => {
  it.each([
    ['unfinished', 4.9, 'stumble'], ['unfinished', 5, 'shoulderRoll'], ['grab', 2, 'stumble'], ['grab', 9, 'shoulderRoll'],
    ['crooked', 2, 'hipDrop'], ['crooked', 9, 'hipSlide'], ['manual', 2, 'sitBack'], ['manual', 9, 'backSlide'],
    ['drop', 2, 'crumple'], ['drop', 9, 'crumpleRoll'], ['wall', 9.5, 'wallBounce'],
  ] as const)('%s at %f m/s is a %s', (reason, speed, fall) => expect(pickFall(reason, speed)).toBe(fall));
});

describe('timing', () => {
  it('takes 1.2 s slow to 2.2 s fast, and drops at least 1.6 s', () => {
    expect(bailDuration('crooked', 0)).toBeCloseTo(1.2);
    expect(bailDuration('crooked', 7)).toBeCloseTo(1.7);
    expect(bailDuration('crooked', 15)).toBeCloseTo(2.2);
    expect(bailDuration('drop', 0)).toBeCloseTo(1.6);
    expect(bailDuration('drop', 12)).toBeCloseTo(2.2);
    expect(getupDuration(2)).toBeCloseTo(0.6);
    expect(getupDuration(12)).toBeCloseTo(0.8);
  });
});

describe('key poses', () => {
  const tracks: [string, FallKey[]][] = [
    ...IDS.map((id) => [id, FALLS[id].keys] as [string, FallKey[]]),
    ...Object.entries(GETUPS),
  ];
  it.each(tracks)('%s runs in order, with turns small enough to blend', (_, keys) => {
    for (let i = 1; i < keys.length; i++) {
      expect(keys[i].t).toBeGreaterThan(keys[i - 1].t);
      expect(THREE.MathUtils.radToDeg(turnOf(keys[i - 1]).angleTo(turnOf(keys[i])))).toBeLessThan(120);
    }
    expect(keys[0].t).toBeGreaterThan(0);
    expect(keys[keys.length - 1].t).toBeLessThanOrEqual(1);
  });

  it.each(IDS)('%s ends on its rest at 1', (id) => expect(lastOf(FALLS[id].keys).t).toBe(1));

  it.each(tracks)('%s puts no hip, hand or foot target below the surface', (_, keys) => {
    for (const k of keys) for (const p of [k.hip, ...k.hands, ...k.feet]) expect(p[1]).toBeGreaterThanOrEqual(0);
  });

  it.each(IDS)('%s gets up from exactly where it landed', (id) => {
    for (const side of [1, -1] as const) {
      const up = sampleGetup(id, 0, side);
      expectSame(up, sampleFall(id, 1, side));
      expect(up.standWeight).toBe(0);
    }
  });

  it('mirrors a fall to the other side', () => {
    const l = sampleFall('hipSlide', 0.7, 1), r = sampleFall('hipSlide', 0.7, -1);
    expect(l.hands[0].x).toBeGreaterThan(0.3);
    expect(r.hands[0].x).toBeCloseTo(-l.hands[0].x);
    expect(r.hands[0].y).toBeCloseTo(l.hands[0].y);
    const up = (k: SampledKey) => new THREE.Vector3(0, 1, 0).applyQuaternion(k.turn);
    expect(up(r).x).toBeCloseTo(-up(l).x);
    expect(up(r).y).toBeCloseTo(up(l).y);
    expect(r.joints.spine![2]).toBeCloseTo(-l.joints.spine![2]);
  });

  it('reaches standing only at the end', () => {
    for (const id of IDS) {
      const last = lastOf(GETUPS[FALLS[id].rest]).t;
      expect(sampleGetup(id, last, 1).standWeight).toBe(0);
      expect(sampleGetup(id, (last + 1) / 2, 1).standWeight).toBeGreaterThan(0.2);
      expect(sampleGetup(id, 0.99, 1).standWeight).toBeLessThan(1);
      expect(sampleGetup(id, 1, 1).standWeight).toBe(1);
    }
  });

  it('ends each rest the right way up', () => {
    expect(chest('stumble').y).toBeLessThan(-0.8);
    for (const id of ['sitBack', 'backSlide', 'shoulderRoll', 'wallBounce'] as const) expect(chest(id).y).toBeGreaterThan(0.4);
    for (const id of ['hipDrop', 'hipSlide', 'crumple', 'crumpleRoll'] as const) expect(torsoUp(id).x).toBeGreaterThan(0.6);
  });
});
