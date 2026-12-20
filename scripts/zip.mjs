#!/usr/bin/env node
// Zips dist/ into build/<gameId>-html5.zip with index.html at the top level
// (itch.io's requirement), and checks itch's documented limits
// (https://itch.io/docs/creators/html5): at most 1,000 files, paths up to
// 240 characters, files up to 200 MB, plus our own 20 MB budget for the zip.
// Usage: node scripts/zip.mjs [distDir] [outName]

import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';

const root = new URL('..', import.meta.url).pathname;
const config = JSON.parse(readFileSync(join(root, 'jamkit.config.json'), 'utf8'));
const dist = join(root, process.argv[2] ?? 'dist');
const outName = process.argv[3] ?? `${config.gameId}-html5.zip`;
const BUDGET = 20 * 1024 * 1024;

if (!existsSync(join(dist, 'index.html'))) {
  console.error(`✗ ${relative(root, dist)}/index.html not found. Run the build first.`);
  process.exit(1);
}

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk(dist).filter((f) => !f.endsWith('.DS_Store'));
if (files.length > 1000) {
  console.error(`✗ ${files.length} files: itch.io allows at most 1,000 in an HTML5 zip.`);
  process.exit(1);
}

const tooLong = files.map((f) => relative(dist, f)).filter((p) => p.length > 240);
if (tooLong.length) {
  console.error(`✗ Paths over 240 characters (itch limit): ${tooLong.join(', ')}`);
  process.exit(1);
}
const big = files.filter((f) => statSync(f).size > 200 * 1024 * 1024);
if (big.length) {
  console.error(`✗ Files over 200 MB (itch limit): ${big.join(', ')}`);
  process.exit(1);
}

const entries = {};
for (const f of files) {
  // Already-compressed formats are stored, everything else deflated.
  const level = /\.(png|jpe?g|webp|gif|ogg|mp3|m4a|woff2?)$/i.test(f) ? 0 : 9;
  entries[relative(dist, f).split('\\').join('/')] = [readFileSync(f), { level }];
}
const zip = zipSync(entries, { mtime: new Date('2026-01-01T00:00:00Z') });
mkdirSync(join(root, 'build'), { recursive: true });
const out = join(root, 'build', outName);
writeFileSync(out, zip);

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`✓ ${relative(root, out)}: ${kb(zip.length)} (${files.length} files, index.html at top level)`);
if (zip.length > BUDGET) {
  console.error(`✗ Zip is over the 20 MB budget (${kb(zip.length)}).`);
  process.exit(1);
}
