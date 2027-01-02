// How well a player sees the board and the feet in real combos, played frame by frame with real keys.
// node tools/shots/tricks.ts URL OUT [desktop|phone] [skin] [ride,ride|all] [shot every n frames, 0 for none]
// Needs a dev server at URL. Numbers go to OUT/<size>-<skin>.json, pictures beside them
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RIDES } from './trickRides.ts';

const { chromium } = createRequire(import.meta.url)('playwright-core') as typeof import('playwright-core');
const [URL_, OUT, size = 'desktop', skin = 'teta', which = 'all', every = '0'] = process.argv.slice(2);
const phone = size === 'phone', win = 'C:/Program Files/Google/Chrome/Application/chrome.exe', mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: existsSync(win) ? win : mac, headless: true, args: ['--enable-gpu', `--use-angle=${existsSync(win) ? 'd3d11' : 'metal'}`, '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio'] });
const context = await browser.newContext({ viewport: phone ? { width: 956, height: 440 } : { width: 1920, height: 1080 }, hasTouch: phone, isMobile: phone, deviceScaleFactor: phone ? 2 : 1 });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
await page.addInitScript(({ skin, set }) => {
  localStorage.setItem('anan_skate_save', JSON.stringify({ skin, stance: 'regular' }));
  localStorage.setItem('anan_skate_settings', JSON.stringify({ hints: false, quality: 'high', time: 'day', sound: 0, music: 0, ...set }));
  // After __hold() time stands still, and __step(n) plays that many sixtieths of a second
  const w = window as any, raf = w.requestAnimationFrame.bind(w), now = performance.now.bind(performance);
  let held = false, at = 0, queue: FrameRequestCallback[] = [];
  w.requestAnimationFrame = (f: FrameRequestCallback) => (held ? queue.push(f) : raf((t: number) => (held ? queue.push(f) : f(t))));
  performance.now = () => (held ? at : now());
  w.__hold = () => { at = now(); held = true; };
  w.__step = (n = 1) => { while (n--) { at += 1000 / 60; const q = queue; queue = []; for (const f of q) f(at); } };
  let seed = 7;
  Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}, { skin, set: JSON.parse(process.env.SET ?? '{}') });
await page.goto(URL_);
await page.waitForFunction(() => (window as any).__game?.city && (window as any).__game.skaterModel.loaded, null, { timeout: 90000 });
await page.waitForTimeout(2500);
await page.getByRole('button', { name: /^Skate/ }).first().click();
await page.waitForTimeout(1500);
await page.evaluate(() => (window as any).__hold());
await page.waitForTimeout(100);

const all: Record<string, unknown[]> = {}, built = new Set<string>();
for (const ride of RIDES.filter((r) => which === 'all' || which.split(',').includes(r.name))) {
  const rows: any[] = [];
  // Nothing left over from the ride before
  await page.keyboard.down('Enter');
  await page.evaluate(() => (window as any).__step(2));
  await page.keyboard.up('Enter');
  await page.evaluate((r) => {
    const g = (window as any).__game;
    g.placeAt({ x: r.at[0], y: r.at[1], z: r.at[2], yaw: r.at[3] }, r.speed);
  }, ride);
  for (const w of ride.walls ?? []) {
    if (built.has(String(w))) continue;
    built.add(String(w));
    await page.evaluate(async (w) => (await import(/* @vite-ignore */ '/src/dev/trickSight.ts' as string)).wall((window as any).__game, w), w);
  }
  let shots = 0, up = -1;
  for (let f = 0; f < ride.frames; f++) {
    for (const k of `${ride.keys[f] ?? ''} ${(up >= 0 && ride.air?.[f - up]) || ''}`.split(' ').filter(Boolean)) await (k[0] === '+' ? page.keyboard.down(k.slice(1)) : page.keyboard.up(k.slice(1)));
    const watch = f >= ride.from && f % 3 === 0;
    const row = await page.evaluate(async ({ watch }) => {
      const w = window as any, g = w.__game;
      w.__step(1);
      const s = g.skater;
      if (!watch) return { air: s.isAirborne };
      const { sight, blocked } = await import(/* @vite-ignore */ '/src/dev/trickSight.ts' as string);
      const bf = g.scene.getObjectByName('boardFlip').rotation;
      return { trick: s.trick, t: +s.trickProgress.toFixed(3), air: s.isAirborne, grind: s.grindType, wall: s.wallRiding, fakie: s.fakie, mode: g.riderMode.mode, y: +s.feet.y.toFixed(2), x: +s.feet.x.toFixed(2), z: +s.feet.z.toFixed(2), speed: +s.speed.toFixed(1), turn: +bf.x.toFixed(2), chain: g.trickSystem.comboChain.join(' + '), dist: +g.followCam.camera.position.distanceTo(s.position).toFixed(2), yaw: +g.followCam.getCameraYaw().toFixed(3), blocked: blocked(g), ...sight(g) };
    }, { watch });
    if (up < 0 && row.air) up = f;
    if (watch) rows.push({ f, ...row });
    if (f >= ride.from && +every > 0 && (f - ride.from) % +every === 0) { await page.screenshot({ path: join(OUT, `${size}-${skin}-${ride.name}-${String(shots++).padStart(2, '0')}.jpg`), quality: 88, type: 'jpeg' }); }
  }
  for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'KeyQ', 'KeyE', 'Space', 'ShiftLeft']) await page.keyboard.up(k);
  all[ride.name] = rows;
  const tricks = rows.filter((r) => (r.trick !== 'none' && r.trick !== 'ollie') || r.grind), mean = (v: (r: any) => number) => tricks.reduce((a, r) => a + v(r), 0) / Math.max(1, tricks.length);
  const share = (k: 'board' | 'left' | 'right') => Math.round(100 * mean((r) => r[k].seen / Math.max(1, r[k].all)));
  const clear = tricks.filter((r) => r.board.seen > r.board.all * 0.5 && r.left.seen > r.left.all * 0.3 && r.right.seen > r.right.all * 0.3).length;
  console.log(ride.name.padEnd(12), `frames ${tricks.length}  clear ${Math.round((100 * clear) / Math.max(1, tricks.length))}%  board ${Math.round(mean((r) => r.board.long))} px long, ${Math.round(mean((r) => r.board.seen))} px seen (${share('board')}%)  feet ${Math.round(mean((r) => r.left.seen + r.right.seen))} px (${share('left')}% ${share('right')}%)  rider ${Math.round(100 * mean((r) => r.tall))}%  under text ${Math.round(mean((r) => r.under))}  dist ${mean((r) => r.dist).toFixed(2)}  landing out of picture ${tricks.filter((r) => r.air && Math.max(Math.abs(r.land[0]), Math.abs(r.land[1])) > 0.97).length}  camera blocked ${rows.filter((r) => r.blocked).length}/${rows.length}  end ${rows.at(-1)?.mode} ${rows.map((r) => r.chain).filter(Boolean).at(-1)}`);
}
writeFileSync(join(OUT, `${size}-${skin}.json`), JSON.stringify(all));
await browser.close();
process.exit(0);
