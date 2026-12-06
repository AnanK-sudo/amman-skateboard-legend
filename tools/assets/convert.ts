import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { basename, dirname, extname, join, relative } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { serveStatic } from './server.ts';
import type { KitConfig } from './packs.config.ts';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core') as typeof import('playwright-core');

export const ROOT = join(import.meta.dirname, '..', '..');
export const SRC = join(ROOT, 'assets-src');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export interface SourceItem { url: string; ext: string; name: string; folder: string; mtl: string | null; siblings: string[]; split: string | null; file: string }

const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

const url = (abs: string) => '/' + relative(ROOT, abs).split('/').map(encodeURIComponent).join('/');
const IMG = /\.(png|jpe?g|tga|bmp)$/i;

export function sourceItems(cfg: KitConfig): SourceItem[] {
  return cfg.sources.flatMap((rule) => {
    const packDir = join(SRC, rule.pack);
    return walk(packDir)
      .filter((f) => {
        const rel = relative(packDir, f);
        return rule.include.test(rel) && !(rule.exclude && rule.exclude.test(rel));
      })
      .sort()
      .map((f) => {
        const dir = dirname(f);
        const ext = extname(f).slice(1).toLowerCase();
        const mtl = f.replace(/\.obj$/i, '.mtl');
        return {
          file: f,
          url: url(f),
          ext,
          name: rule.nameFrom === 'folder' ? basename(dir) : basename(f, extname(f)),
          folder: basename(dir),
          mtl: ext === 'obj' && existsSync(mtl) ? url(mtl) : null,
          siblings: readdirSync(dir).filter((n) => IMG.test(n)).map((n) => url(join(dir, n))),
          split: rule.split ? rule.split.source : null,
        };
      });
  });
}

export function textureIndex(cfg: KitConfig): Record<string, string> {
  const index: Record<string, string> = {};
  for (const pack of new Set(cfg.sources.map((s) => s.pack))) {
    for (const f of walk(join(SRC, pack))) if (IMG.test(f)) index[basename(f).toLowerCase()] ??= url(f);
    const over = join(SRC, 'overrides', pack);
    if (existsSync(over)) for (const f of walk(over)) if (IMG.test(f)) index[basename(f).toLowerCase()] = url(f);
  }
  return index;
}

export interface Converter { convert(cfg: KitConfig, outDir: string): Promise<{ count: number; missing: string[]; log: string[] }>; list(cfg: KitConfig): Promise<string[]>; close(): Promise<void> }

export async function openConverter(): Promise<Converter> {
  const { server, port } = await serveStatic(ROOT);
  const browser: Browser = await chromium.launch({ executablePath: CHROME, headless: true });
  let outDir = '';
  const page: Page = await browser.newPage();
  page.on('pageerror', (e) => console.error('converter page error:', String(e).slice(0, 300)));
  await page.exposeFunction('saveFile', (name: string, b64: string) => {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, name), Buffer.from(b64, 'base64'));
  });
  await page.goto(`http://127.0.0.1:${port}/tools/assets/converter.html`);
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready === true);
  const spec = (cfg: KitConfig) => ({
    kit: cfg.kit, scale: cfg.scale ?? 1, maxTex: Math.max(cfg.maxTex * 2, 512), people: !!cfg.people,
    items: sourceItems(cfg), texIndex: textureIndex(cfg),
  });
  return {
    async convert(cfg, dir) {
      outDir = dir;
      return page.evaluate((s) => (window as unknown as { convertKit: (x: unknown) => Promise<{ count: number; missing: string[]; log: string[] }> }).convertKit(s), spec(cfg));
    },
    async list(cfg) {
      return page.evaluate((s) => (window as unknown as { listNodes: (x: unknown) => Promise<string[]> }).listNodes(s), spec(cfg));
    },
    async close() { await browser.close(); server.close(); },
  };
}
