/**
 * Turns photo scans of real ground and walls into the pictures `src/shaders/scans.ts` lays over the built surfaces.
 * node tools/assets/scans.ts <folder with <name>_diff.jpg and <name>_nor_gl.jpg>
 * The scans are Poly Haven's (polyhaven.com, CC0).
 */
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SIZE = 1024;
/** even: pixels over which light and dark patches are levelled, or the eye finds the same patch in every tile. Blocks keep their own shade */
const SCANS = { concrete: { from: 'asphalt_04', even: 90 }, blocks: { from: 'medieval_blocks_03', even: 300 }, flags: { from: 'large_grey_tiles', even: 300 }, plaster: { from: 'white_plaster_02', even: 90 }, asphalt: { from: 'worn_asphalt', even: 60 } };

const linear = (v: number) => (v / 255) ** 2.2;
const src = process.argv[2], out = join(import.meta.dirname, '..', '..', 'public', 'assets', 'scans');
if (!src) throw new Error('Which folder are the scans in?');
mkdirSync(out, { recursive: true });

for (const [name, { from, even }] of Object.entries(SCANS)) {
  const raw = async (pic: sharp.Sharp) => (await pic.removeAlpha().raw().toBuffer());
  const small = await sharp(join(src, `${from}_diff.jpg`)).resize(SIZE, SIZE).png().toBuffer();
  const pic = await raw(sharp(small));
  // Blurred past its own edges, as the picture repeats
  const wide = await sharp(small).extend({ top: 512, bottom: 512, left: 512, right: 512, extendWith: 'repeat' }).png().toBuffer();
  const soft = await raw(sharp(await sharp(wide).blur(even / 2).png().toBuffer()).extract({ left: 512, top: 512, width: SIZE, height: SIZE }));
  const ratio = Buffer.alloc(pic.length);
  // How much lighter or darker each spot is than what is round it, as a root: 128 is no change, 255 is four times
  for (let i = 0; i < pic.length; i++) ratio[i] = Math.min(255, 127.5 * Math.sqrt(linear(pic[i]) / Math.max(0.002, linear(soft[i]))));
  const shade = join(out, `${name}.webp`), relief = join(out, `${name}-relief.webp`);
  await sharp(ratio, { raw: { width: SIZE, height: SIZE, channels: 3 } }).webp({ quality: 76, smartSubsample: true }).toFile(shade);
  await sharp(join(src, `${from}_nor_gl.jpg`)).resize(SIZE, SIZE).webp({ quality: 80, smartSubsample: true }).toFile(relief);
  console.log(name, Math.round(statSync(shade).size / 1024), Math.round(statSync(relief).size / 1024), 'KB');
}
