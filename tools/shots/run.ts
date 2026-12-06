import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import type { Browser, Page } from 'playwright-core';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core') as typeof import('playwright-core');

export const ROOT = join(import.meta.dirname, '..', '..');

export interface ShotSession { open(query: string, width: number, height: number): Promise<{ page: Page; stats: Record<string, unknown> }>; close(): Promise<void> }

export async function startShots(): Promise<ShotSession> {
  const vite: ViteDevServer = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), server: { host: '127.0.0.1', port: 5240, strictPort: false }, logLevel: 'error' });
  await vite.listen();
  const base = vite.resolvedUrls?.local[0] ?? 'http://127.0.0.1:5240/';
  const browser: Browser = await chromium.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  return {
    async open(query, width, height) {
      const page = await browser.newPage({ viewport: { width, height } });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
      await page.goto(`${base}shots.html?${query}`);
      await Promise.race([
        page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready === true, null, { timeout: 300000 }),
        new Promise((_, reject) => page.on('pageerror', reject)),
      ]);
      const stats = await page.evaluate(() => (window as unknown as { __stats: Record<string, unknown> }).__stats);
      if (errors.length) console.warn(`page errors (${query}):`, errors.join(' | '));
      return { page, stats };
    },
    async close() { await browser.close(); await vite.close(); },
  };
}
