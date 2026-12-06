import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOG } from '../../src/world/assets/catalog.gen.ts';

const ROOT = process.argv[2] ?? join(import.meta.dirname, '..', '..');
const layoutsDir = join(ROOT, 'src/world/zones/layouts');
const text = readdirSync(layoutsDir).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(join(layoutsDir, f), 'utf8')).join('\n');
const used = new Set([...text.matchAll(/['"`]([a-z-]+\/[A-Za-z0-9_]+)['"`]/g)].map((m) => m[1]).filter((id) => CATALOG[id]));
for (const m of text.matchAll(/character:\s*['"`]([A-Za-z0-9_]+)['"`]/g)) used.add(`people/${m[1]}`);

// Road pieces come in four texture variants of the same shapes; count shapes, not variants
const family = (id: string) => (id.startsWith('urban-roads/') ? id.replace(/road_\d_/, 'road_N_') : id.replace(/_(alt\d?|blue|red|dirty|rusted|rubber)$/, ''));

const rows = new Map<string, { total: Set<string>; used: Set<string> }>();
for (const e of Object.values(CATALOG)) {
  const kit = e.kit.startsWith('people/') ? 'people' : e.kit;
  const row = rows.get(kit) ?? { total: new Set(), used: new Set() };
  row.total.add(family(e.id));
  if (used.has(e.id)) row.used.add(family(e.id));
  rows.set(kit, row);
}
for (const [kit, r] of [...rows].sort()) {
  const pct = Math.round((100 * r.used.size) / r.total.size);
  console.log(`${kit.padEnd(16)} ${String(r.used.size).padStart(4)} / ${String(r.total.size).padEnd(4)} ${String(pct).padStart(3)}%${pct < 60 ? '  under 60%' : ''}`);
}
