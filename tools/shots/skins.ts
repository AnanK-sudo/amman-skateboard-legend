import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, startShots } from './run.ts';

const poses = process.argv.slice(2).length ? process.argv.slice(2) : ['cruise', 'push', 'kickflip', 'walk', 'portraits'];
const out = join(ROOT, 'shots', 'skins');
mkdirSync(out, { recursive: true });

const session = await startShots();
try {
  for (const pose of poses) {
    const { page } = await session.open(`zone=skins&pose=${pose}`, 1750, 500);
    await page.screenshot({ path: join(out, `${pose}.png`), fullPage: true });
    await page.close();
    console.log(pose);
  }
} finally {
  await session.close();
}
