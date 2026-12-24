// Replaces the Moroccan deck in src/assets/cards/maroc with your own SVG or PNG files.
//   npm run cards -- path/to/folder
// File names need a number (1-7, 10-12) and a suit in Darija, Spanish or English:
//   ronda-10-flouss.svg, 6 zrawet.png, cups-07.svg ...
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const SUITS = {
  coins: ['coins', 'oros', 'flouss', 'flous', 'dhab', 'dheb'],
  cups: ['cups', 'copas', 'jeben', 'jben', 'tbaye9'],
  swords: ['swords', 'espadas', 'syouf', 'siouf'],
  clubs: ['clubs', 'bastos', 'zrawet', 'zrawt'],
};
const W = 400, H = 615, PAD = 14, PAPER = '#fffdf8';

const folder = process.argv[2];
if (!folder) { console.error('Usage: npm run cards -- path/to/folder'); process.exit(1); }

const found = new Map();
for (const file of await readdir(folder)) {
  if (!/\.(svg|png)$/i.test(file)) continue;
  const words = file.toLowerCase().replace(/\.\w+$/, '').split(/[^a-z0-9]+/);
  const suit = Object.keys(SUITS).find((s) => SUITS[s].some((n) => words.includes(n)));
  const rank = words.filter((w) => /^\d+$/.test(w)).map(Number).find((n) => (n >= 1 && n <= 7) || (n >= 10 && n <= 12));
  if (!suit || !rank) { console.warn(`Skipped, no suit or number in the name: ${file}`); continue; }
  found.set(`${suit}-${String(rank).padStart(2, '0')}`, join(folder, file));
}
const missing = Object.keys(SUITS).flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 10, 11, 12].map((r) => `${s}-${String(r).padStart(2, '0')}`))
  .filter((id) => !found.has(id));
if (missing.length) { console.error(`Nothing changed. Missing ${missing.length} of 40: ${missing.join(', ')}`); process.exit(1); }

// Build the full set aside first, so a bad file never leaves a mixed deck.
const out = resolve('src/assets/cards/maroc');
const tmp = join(out, '.new');
await mkdir(tmp, { recursive: true });
try {
  for (const [id, file] of found) {
    const art = await sharp(file, { density: 300, limitInputPixels: false })
      .resize(W - PAD * 2, H - PAD * 2, { fit: 'contain', background: PAPER }).flatten({ background: PAPER }).toBuffer();
    await sharp(art).extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, background: PAPER }).webp({ quality: 66 }).toFile(join(tmp, `${id}.webp`));
  }
  for (const id of found.keys()) await rename(join(tmp, `${id}.webp`), join(out, `${id}.webp`));
} finally { await rm(tmp, { recursive: true, force: true }); }
console.log('40 cards replaced. Update src/assets/cards/LICENSE.md and the credit in src/ui/i18n.ts.');
