import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { KITS, TILING, type KitConfig } from './packs.config.ts';
import { ROOT, SRC, openConverter, sourceItems } from './convert.ts';
import { optimizeGlb } from './optimize.ts';
import { writeCatalog } from './catalog.ts';

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--'));
const force = args.includes('--force');
const listMode = args.includes('--list');

const HASHES = join(SRC, '.hashes.json');
const hashes: Record<string, string> = existsSync(HASHES) ? JSON.parse(readFileSync(HASHES, 'utf8')) : {};

function kitHash(cfg: KitConfig): string {
  const files = sourceItems(cfg).map((i) => `${i.file}:${statSync(i.file).size}`);
  const over = cfg.sources.map((s) => join(SRC, 'overrides', s.pack)).filter(existsSync)
    .flatMap((d) => readdirSync(d).map((n) => `${n}:${statSync(join(d, n)).size}`));
  const config = JSON.stringify(cfg, (_k, v) => (v instanceof RegExp ? v.source : v));
  return createHash('sha1').update(config + files.join('|') + over.join('|')).digest('hex');
}

const outDir = (cfg: KitConfig) => join(ROOT, 'public/assets', cfg.people ? 'people' : 'kits');
const outputsExist = (cfg: KitConfig) => cfg.people
  ? existsSync(outDir(cfg)) && readdirSync(outDir(cfg)).some((n) => n.endsWith('.glb'))
  : existsSync(join(outDir(cfg), `${cfg.kit}.glb`));

const selected = KITS.filter((k) => only.length === 0 || only.includes(k.kit));
const conv = await openConverter();
try {
  if (listMode) {
    for (const cfg of selected) console.log(cfg.kit, (await conv.list({ ...cfg, sources: cfg.sources.map((s) => ({ ...s, split: undefined })) })).join(', '));
  } else {
    for (const cfg of selected) {
      const h = kitHash(cfg);
      if (!force && hashes[cfg.kit] === h && outputsExist(cfg)) { console.log(`skip ${cfg.kit} (unchanged)`); continue; }
      const t0 = Date.now();
      const res = await conv.convert(cfg, outDir(cfg));
      const files = cfg.people
        ? readdirSync(outDir(cfg)).filter((n) => n.endsWith('.glb')).map((n) => join(outDir(cfg), n))
        : [join(outDir(cfg), `${cfg.kit}.glb`)];
      for (const f of files) await optimizeGlb(f, cfg.maxTex);
      hashes[cfg.kit] = h;
      writeFileSync(HASHES, JSON.stringify(hashes, null, 1));
      const bytes = files.reduce((s, f) => s + statSync(f).size, 0);
      console.log(`${cfg.kit}: ${res.count} assets, ${(bytes / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s` +
        (res.missing.length ? `, missing textures: ${res.missing.slice(0, 8).join(', ')}` : '') +
        (res.log.length ? `, ${res.log.length} renames` : ''));
    }
  }
} finally {
  await conv.close();
}

if (!listMode) {
  const texDir = join(ROOT, 'public/assets/textures');
  mkdirSync(texDir, { recursive: true });
  for (const t of TILING) {
    await sharp(join(SRC, t.pack, t.file)).resize(512, 512, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(join(texDir, `${t.name}.jpg`));
  }
  const { entries, bytes } = await writeCatalog(ROOT, TILING.map((t) => t.name));
  console.log(`catalog: ${entries} entries, ${(bytes / 1e6).toFixed(1)} MB total`);
  const sizes = readdirSync(join(ROOT, 'public/assets/kits')).map((n) => [n, statSync(join(ROOT, 'public/assets/kits', n)).size] as const);
  console.log('largest kits:', sizes.sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, s]) => `${n} ${(s / 1e6).toFixed(1)} MB`).join(', '));
}
