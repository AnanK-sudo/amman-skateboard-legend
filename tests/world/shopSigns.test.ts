import { describe, it, expect } from 'vitest';
import { CATALOG } from '@/world/assets/catalog.gen';
import { SHOP_SIGNS } from '@/world/assets/shopSigns';
import { roofGear, roofsOf } from '@/world/objects/RoofGear';
import { THE_WADI_LAYOUT } from '@/world/zones/layouts/theWadi';

const signs = Object.values(SHOP_SIGNS).flat();

/** Picked by the game's owner. QahwaBlk has its logo instead */
const NAMES = ['صيدليه زهور الشفا', 'دولمه ابو شكري', 'ملوخية ماما', 'تيتا رهيبة', 'طمرية', 'سوبرماركت وائل', 'Authintage', 'مخيطة امجد سموري', 'سامح مول', 'ياسر مول', 'استقلال مول', 'مكتبة الاستقلال', 'حلاق السعادة', 'صالون الانامل الذهبية', 'دراي كلين مدينة النظافة', 'مخابز قبلان', 'نور هوم للمفروشات', 'Batta shoes'];
/** Kit pictures on buildings no zone uses */
const UNSEEN = ['Shops_06', 'Shops_08', 'Shops_09', 'Shops_28', 'Shops_29', 'Shops_30', 'Shops_31'];

describe('shop signs', () => {
  it.each(NAMES)('has %s on a shop that stands somewhere, once', (name) => {
    const on = Object.keys(SHOP_SIGNS).filter((m) => SHOP_SIGNS[m].some((s) => s.text === name));
    expect(on).toHaveLength(1);
    expect(UNSEEN).not.toContain(on[0]);
  });

  it('has the QahwaBlk logo once', () => {
    expect(signs.filter((s) => s.logo)).toHaveLength(1);
  });

  it('keeps every sign inside its picture', () => {
    for (const { at: [x0, y0, x1, y1] } of signs) {
      expect(x0 >= 0 && y0 >= 0 && x1 <= 1 && y1 <= 1 && x0 < x1 && y0 < y1).toBe(true);
    }
  });
});

describe('roof gear', () => {
  const roofs = roofsOf(THE_WADI_LAYOUT.placements);

  it('finds the flat roofs of a zone, and only below the top of their buildings', () => {
    expect(roofs.length).toBeGreaterThan(5);
    const tallest = Math.max(...THE_WADI_LAYOUT.placements.map((p) => CATALOG[p.id].size[1] * (p.scale ?? 1)));
    for (const r of roofs) expect(r.y).toBeLessThanOrEqual(tallest);
  });

  it('puts the same things on the same roof every time', () => {
    const verts = (n: number) => roofGear(roofs[0], n).geometry.attributes.position.count;
    expect(verts(3)).toBe(verts(3));
    expect(verts(3)).toBeGreaterThan(0);
  });
});
