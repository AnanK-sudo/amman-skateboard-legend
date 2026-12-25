import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, startShots } from './run.ts';

const ZONES = ['skate_park', 'street', 'old_amman', 'wadi'];
const arg = process.argv[2] ?? 'all';
const zones = arg === 'all' ? [...ZONES, 'world'] : [arg];
const out = join(ROOT, 'shots');
mkdirSync(out, { recursive: true });

const session = await startShots();
try {
  for (const zone of zones) {
    for (let cam = 0; cam < 4; cam++) {
      const { page, stats } = await session.open(`zone=${zone}&cam=${cam}`, 1600, 900);
      await page.screenshot({ path: join(out, `${zone}-${cam}.png`), timeout: 120000 });
      if (cam === 0) {
        writeFileSync(join(out, `${zone}.json`), JSON.stringify(stats, null, 1));
        console.log(zone, JSON.stringify(stats));
      }
      await page.close();
    }
  }
} finally {
  await session.close();
}
