import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { frontOpenings } from '@/world/objects/StoneHouse';
import { FLOOR_HEIGHT, rowFloors } from '@/world/objects/RowFloors';
import { OLD_AMMAN_BUILDINGS, shopFronts } from '@/world/zones/layouts/oldAmman';
import { STREET_SPOT_FLOORS, STREET_SPOT_LAYOUT } from '@/world/zones/layouts/streetSpot';
import { CATALOG } from '@/world/assets/catalog.gen';

describe('the stone houses of Old Amman', () => {
  it.each(OLD_AMMAN_BUILDINGS.map((b) => [`${b.x}, ${b.z}`, b] as const))('%s: every window clear of the next, of the shops and of the roof', (_, b) => {
    const shops = shopFronts(b), all = frontOpenings(b, shops);
    expect(all.length).toBeGreaterThan(1);
    for (const o of all) {
      expect(Math.abs(o.x) + 0.6).toBeLessThan(b.w / 2);
      expect(o.y + (o.door ? 2.3 : 1.65)).toBeLessThan(b.h);
      if (o.y < 2) for (const s of shops) expect(Math.abs(s - o.x)).toBeGreaterThan(2.5);
      for (const p of all) if (p !== o && Math.abs(p.y - o.y) < 1.5) expect(Math.abs(p.x - o.x)).toBeGreaterThan(1.05);
    }
  });
});

describe('the flats over the downtown shops', () => {
  it('stand on what is under them, and carry what is over them', () => {
    const panels = STREET_SPOT_LAYOUT.placements.filter((p) => p.id.startsWith('facades/'));
    for (const f of STREET_SPOT_FLOORS) {
      const under = [...panels.map((p) => ({ x: p.x, z: p.z, top: (p.y ?? 0) + CATALOG[p.id].size[1] * (p.scale ?? 1) })), ...STREET_SPOT_FLOORS.map((o) => ({ x: o.x, z: o.z, top: o.y + o.floors * FLOOR_HEIGHT }))];
      expect(under.some((u) => u.x === f.x && Math.sign(u.z) === Math.sign(f.z) && Math.abs(u.top - f.y) < 0.01)).toBe(true);
    }
  });

  it('have two windows a floor, in the plan of the wall', () => {
    const house = rowFloors({ ...STREET_SPOT_FLOORS[0], floors: 2, draw: 3 });
    const wall = (house.children[0] as THREE.Mesh).geometry.attributes.wall;
    const front = Array.from({ length: wall.count }, (_, i) => [wall.getX(i), wall.getY(i), wall.getZ(i)]).filter(([, , storeys]) => storeys > 0);
    expect(front).toHaveLength(4);
    expect(Math.max(...front.map(([x]) => x))).toBeCloseTo(2);
    expect(Math.max(...front.map(([, y]) => y))).toBeCloseTo(2);
    expect(front[0][2] % 64).toBe(2);
  });
});
