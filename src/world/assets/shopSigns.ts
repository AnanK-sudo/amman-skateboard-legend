import * as THREE from 'three';
import { lettering } from '@/world/objects/PaintedSign';
import { drawQahwaBlk } from './qahwaBlk';

interface Sign {
  /** Part of the picture it covers, as fractions from the top left: x0, y0, x1, y1 */
  at: [number, number, number, number];
  text: string;
  back: string;
  ink: string;
  /** The QahwaBlk logo in place of lettering */
  logo?: boolean;
  /** An awning whose ends turn the corner: the lettering keeps to the middle */
  awning?: boolean;
}

const sign = (at: Sign['at'], text: string, back: string, ink: string): Sign => ({ at, text, back, ink });
const awning = (...s: Parameters<typeof sign>): Sign => ({ ...sign(...s), awning: true });

/**
 * The shops at the foot of the big buildings came with English signs. These go over them, by material.
 * Nineteen of the names were picked by the game's owner, spelled as they gave them; the rest are general ones. The row houses are done in the files by tools/assets/signs.ts
 */
export const SHOP_SIGNS: Record<string, Sign[]> = {
  Shops: [sign([0, 0, 1, 0.24], 'Batta shoes', '#c4161c', '#ffffff'), sign([0.39, 0.54, 0.51, 0.65], 'تنزيلات', '#c9202c', '#ffffff')],
  Shops_01: [sign([0, 0, 1, 0.17], 'إكسسوارات الست', '#efece4', '#b3202a')],
  Shops_02: [awning([0, 0.11, 1, 0.355], 'صالون الانامل الذهبية', '#f0cf4a', '#1d4f9c')],
  Shops_04: [awning([0, 0.08, 1, 0.375], 'نور هوم للمفروشات', '#f2c21c', '#b3141f'), sign([0, 0.385, 0.35, 0.51], 'بالتقسيط', '#2c62a8', '#ffffff')],
  Shops_06: [sign([0, 0.1, 1, 0.365], 'محاسبة وتدقيق', '#f4f4f2', '#1c3a8c')],
  Shops_07: [sign([0.475, 0.2, 0.695, 0.87], 'للإيجار', '#23262b', '#f0d060')],
  Shops_08: [sign([0.08, 0.02, 0.91, 0.19], 'حلاق الملوك', '#f4f1ea', '#b3141f')],
  Shops_09: [sign([0, 0.075, 1, 0.29], 'عطارة الشام', '#7d1230', '#f3dc7a')],
  Shops_10: [sign([0.045, 0.06, 0.82, 0.415], 'مخيطة امجد سموري', '#e9e9e6', '#8e1b1b'), sign([0.22, 0.45, 0.505, 0.85], 'عروض', '#1f4e8c', '#f7d038'), sign([0.52, 0.49, 0.765, 0.84], 'جديد', '#c9202c', '#ffffff')],
  Shops_11: [sign([0, 0.03, 1, 0.31], 'صيدليه زهور الشفا', '#1f7a4a', '#ffffff'), sign([0, 0.315, 1, 0.52], 'أدوية ومستلزمات طبية', '#eef3ee', '#1f7a4a')],
  Shops_12: [sign([0, 0.12, 0.485, 0.445], 'حلاق السعادة', '#14549c', '#ffffff'), sign([0.49, 0.02, 1, 0.455], 'مخابز قبلان', '#e2a92c', '#5a2410')],
  Shops_13: [{ at: [0, 0, 1, 0.365], text: '', back: '#17181a', ink: '', logo: true }],
  Shops_14: [sign([0.06, 0, 0.745, 0.2], 'دراي كلين مدينة النظافة', '#a8324c', '#ffffff')],
  Shops_15: [sign([0.09, 0, 0.66, 0.2], 'مكتبة الاستقلال', '#eceae4', '#5c2a6e')],
  Shops_16: [sign([0, 0.07, 1, 0.325], 'Authintage', '#2b2a27', '#e9d9b0')],
  Shops_18: [sign([0, 0.06, 1, 0.33], 'سامح مول', '#2f74c0', '#ffffff')],
  Shops_19: [awning([0, 0.09, 1, 0.355], 'دولمه ابو شكري', '#f4f1ea', '#c0392b'), sign([0.52, 0.42, 0.73, 0.58], 'مفتوح', '#1a1a1a', '#ff5a3c')],
  Shops_20: [sign([0, 0, 1, 0.235], 'استقلال مول', '#a5121d', '#ffffff')],
  Shops_21: [sign([0, 0, 1, 0.215], 'عطور ليالي', '#26282c', '#f4efe6')],
  Shops_22: [sign([0, 0.03, 1, 0.36], 'تيتا رهيبة', '#2b2c30', '#f0d9a0')],
  Shops_24: [sign([0, 0.1, 0.61, 0.43], 'ملوخية ماما', '#20242a', '#f4efe6'), sign([0.615, 0.1, 0.985, 0.43], 'أكل بيت', '#20242a', '#f0c040')],
  Shops_25: [awning([0, 0.1, 1, 0.43], 'ياسر مول', '#c41e25', '#f7d038')],
  Shops_26: [sign([0.24, 0.125, 1, 0.33], 'طمرية', '#7d1230', '#f3dc7a'), sign([0.155, 0.33, 1, 0.4], 'طازج كل يوم', '#3f9a4a', '#ffffff')],
  Shops_27: [sign([0.19, 0.03, 0.95, 0.16], 'سوبرماركت وائل', '#3f7a45', '#ffffff')],
  Shops_28: [sign([0, 0.055, 1, 0.335], 'علاج طبيعي', '#1b2440', '#ffffff')],
  Shops_29: [sign([0, 0, 1, 0.325], 'مكتب عقارات', '#1c3fa0', '#ffffff'), sign([0.13, 0.325, 0.86, 0.425], 'كاتب استدعاءات', '#d9d5cb', '#2b2b2b')],
  Shops_30: [sign([0.135, 0.05, 0.64, 0.225], 'مختبر طبي', '#1f6fa8', '#ffffff'), sign([0.34, 0.46, 0.57, 0.62], 'تحاليل', '#dfe6e6', '#c0392b')],
  Shops_31: [sign([0, 0, 1, 0.15], 'مخبز ومعجنات', '#1f5c33', '#f7d038'), sign([0, 0.26, 1, 0.34], 'فطور    غداء    عشاء', '#b8325a', '#ffffff')],
};

/** Sharper than the photographs, so the lettering can be read from the road */
const SCALE = 2;

/** The shop's picture with its sign painted over, or the picture as it was */
export function withArabicSign(map: THREE.Texture | null | undefined, material: string): THREE.Texture | null {
  const signs = SHOP_SIGNS[material];
  const image = map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!map || !signs || !image) return map ?? null;
  const canvas = document.createElement('canvas');
  const w = canvas.width = image.width * SCALE, h = canvas.height = image.height * SCALE;
  const out = new THREE.CanvasTexture(canvas);
  out.flipY = map.flipY;
  out.colorSpace = map.colorSpace;
  out.wrapS = map.wrapS;
  out.wrapT = map.wrapT;
  const draw = () => {
    const c = canvas.getContext('2d');
    if (!c) return;
    c.drawImage(image, 0, 0, w, h);
    for (const { at: [x0, y0, x1, y1], text, back, ink, logo, awning: turns } of signs) {
      const sw = (x1 - x0) * w, sh = (y1 - y0) * h;
      c.fillStyle = back;
      c.fillRect(x0 * w, y0 * h, sw, sh);
      // Grime along the bottom edge, so it sits in the photograph
      c.fillStyle = 'rgba(40, 30, 20, 0.22)';
      c.fillRect(x0 * w, y1 * h - sh * 0.06, sw, sh * 0.06);
      if (logo) drawQahwaBlk(c, (x0 + x1) / 2 * w, (y0 + y1) / 2 * h, sw * 0.9, sh * 0.8);
      else lettering(c, text, (x0 + x1) / 2 * w, y0 * h + sh * 0.54, Math.min(sh * 0.8, sw * 0.5), ink, sw * (turns ? 0.72 : 0.9));
    }
    out.needsUpdate = true;
  };
  draw();
  void document.fonts?.load('40px Lalezar', signs.map((s) => s.text).join('')).then(draw, () => undefined);
  return out;
}
