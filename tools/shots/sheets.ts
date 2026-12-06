import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, startShots } from './run.ts';
import { KITS } from '../../src/world/assets/catalog.gen.ts';

const kits = process.argv.slice(2).length ? process.argv.slice(2) : [...new Set(Object.keys(KITS).map((k) => (k.startsWith('people/') ? 'people' : k)))];
const out = join(ROOT, 'shots', 'kits');
mkdirSync(out, { recursive: true });

const session = await startShots();
try {
  for (const kit of kits) {
    let pages = 1;
    for (let page = 0; page < pages; page++) {
      const { page: p, stats } = await session.open(`kit=${kit}&page=${page}`, 1760, 1100);
      pages = Number(stats.pages);
      await p.screenshot({ path: join(out, `${kit}-${page + 1}.png`), fullPage: true });
      await p.close();
    }
    console.log(kit, `${pages} page(s)`);
  }
} finally {
  await session.close();
}
