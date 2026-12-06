import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SIGNS, type SignSpec } from './signs.config.ts';
import { SRC } from './convert.ts';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core') as typeof import('playwright-core');

const texDir = join(SRC, 'buildings', 'textures');
const outDir = join(SRC, 'overrides', 'buildings');
mkdirSync(outDir, { recursive: true });

// Runs in the page: paints the sign over the source photo, Arabic first, auto-sized to the rectangle
function paint({ spec, dataUrl }: { spec: SignSpec; dataUrl: string }): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const [x0, y0, x1, y1] = spec.rect;
      const x = x0 * c.width, y = y0 * c.height, w = (x1 - x0) * c.width, h = (y1 - y0) * c.height;
      g.fillStyle = spec.bg;
      g.fillRect(x, y, w, h);
      g.strokeStyle = 'rgba(0,0,0,0.25)';
      g.lineWidth = Math.max(2, h * 0.03);
      g.strokeRect(x + g.lineWidth / 2, y + g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth);
      const hasEn = !!spec.english;
      const arH = hasEn ? h * 0.62 : h * 0.8;
      const fit = (text: string, family: string, weight: string, maxH: number, maxW: number) => {
        let size = maxH;
        g.font = `${weight} ${size}px ${family}`;
        const tw = g.measureText(text).width;
        if (tw > maxW) size = (size * maxW) / tw;
        g.font = `${weight} ${size}px ${family}`;
        return size;
      };
      const arabicFonts = "'Geeza Pro', 'Al Bayan', 'Noto Naskh Arabic', sans-serif";
      g.direction = 'rtl';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = spec.fg;
      fit(spec.arabic, arabicFonts, 'bold', arH * 0.78, w * 0.88);
      g.fillText(spec.arabic, x + w / 2, y + arH * 0.55);
      if (hasEn) {
        const bandY = y + arH;
        const bandH = h - arH;
        if (spec.band) {
          g.fillStyle = spec.band;
          g.fillRect(x, bandY, w, bandH);
        }
        g.direction = 'ltr';
        g.fillStyle = spec.band ? '#ffffff' : spec.fg;
        fit(spec.english!, "'Helvetica Neue', Arial, sans-serif", '600', bandH * 0.62, w * 0.8);
        g.fillText(spec.english!, x + w / 2, bandY + bandH * 0.48);
      }
      resolve(c.toDataURL('image/png'));
    };
    img.src = dataUrl;
  });
}

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
await page.setContent('<!doctype html><meta charset="utf-8"><body></body>');
try {
  for (const spec of SIGNS) {
    const src = readFileSync(join(texDir, spec.file));
    const out = await page.evaluate(paint, { spec, dataUrl: `data:image/png;base64,${src.toString('base64')}` });
    writeFileSync(join(outDir, spec.file), Buffer.from(out.split(',')[1], 'base64'));
    console.log('sign', spec.file, '->', spec.arabic);
  }
} finally {
  await browser.close();
}
