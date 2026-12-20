#!/usr/bin/env node
// Jam rules check. Runs before and after `vite build`.
//
//   node scripts/check-rules.mjs            pre-build: config, profile, asset credits
//   node scripts/check-rules.mjs --bundle   post-build: bundle contents + writes credits
//
// Fails (exit 1) when:
//   - the game enables a feature the jam profile forbids (e.g. procgen audio)
//   - a file in src/assets has no credits entry, or a licence the profile disallows
//   - a no-AI profile has an asset not marked humanMade / marked aiGenerated
//   - a CC-BY asset lacks author or source (attribution is a licence condition)
//   - the built bundle contains src/procgen/** or src/demo/** when it must not
// Writes dist/CREDITS.txt (shipped in the zip) and build/itch-credits.html
// (paste into the itch page).

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const errors = [];
const warns = [];

const config = read('jamkit.config.json');
const profiles = read('rules/profiles.json');
const profileId = process.env.JAM_PROFILE || config.profile || 'strict';
const profile = profiles[profileId];
if (!profile) {
  console.error(`✗ Unknown rules profile "${profileId}". Known: ${Object.keys(profiles).filter((k) => !k.startsWith('$')).join(', ')}`);
  process.exit(1);
}

// ---- features vs profile ------------------------------------------------------
const features = config.features ?? {};
if (features.procgenAudio && !profile.procgenAudio) errors.push(`features.procgenAudio is on, but profile "${profileId}" forbids procedurally generated audio.`);
if (features.procgenArt && !profile.procgenArt) errors.push(`features.procgenArt is on, but profile "${profileId}" forbids procedurally generated art.`);

// ---- asset credits --------------------------------------------------------------
const assetsDir = join(root, 'src/assets');
const IGNORE = new Set(['credits.json', 'README.txt', '.gitkeep', '.DS_Store']);
const walk = (d) =>
  existsSync(d)
    ? readdirSync(d).flatMap((f) => {
        const p = join(d, f);
        return statSync(p).isDirectory() ? walk(p) : IGNORE.has(f) ? [] : [relative(assetsDir, p)];
      })
    : [];
const files = walk(assetsDir);
const credits = existsSync(join(assetsDir, 'credits.json')) ? read('src/assets/credits.json').assets ?? [] : [];
const byFile = new Map(credits.map((c) => [c.file, c]));
const FONT = /\.(ttf|otf|woff2?)$/i;
const FONT_LICENSES = new Set(['OFL-1.1', 'Apache-2.0', 'CC0-1.0', 'MIT', 'own']);

for (const f of files) {
  const c = byFile.get(f);
  if (!c) {
    errors.push(`src/assets/${f} has no entry in src/assets/credits.json.`);
    continue;
  }
  if (!c.license) errors.push(`${f}: missing "license".`);
  else if (!profile.allowedLicenses.includes(c.license)) errors.push(`${f}: licence "${c.license}" not allowed by profile "${profileId}" (${profile.allowedLicenses.join(', ')}).`);
  if (FONT.test(f) && !FONT_LICENSES.has(c.license)) errors.push(`${f}: fonts must be OFL-1.1, Apache-2.0, CC0-1.0, MIT or own.`);
  if (/^CC-BY/.test(c.license ?? '') && (!c.author || !c.source)) errors.push(`${f}: ${c.license} needs "author" and "source" for attribution.`);
  if (profile.requireHumanMadeAssets) {
    if (c.aiGenerated) errors.push(`${f}: marked aiGenerated, profile "${profileId}" bans AI-made assets.`);
    if (c.humanMade !== true) errors.push(`${f}: profile "${profileId}" needs "humanMade": true (confirm the asset was made by a person).`);
  }
  if (c.license !== 'own' && !c.source) warns.push(`${f}: no "source" URL recorded.`);
}
for (const c of credits) if (!files.includes(c.file)) warns.push(`credits.json lists ${c.file}, which does not exist.`);

// ---- bundle contents (post-build) -----------------------------------------------
const bundleMode = process.argv.includes('--bundle');
if (bundleMode) {
  const report = join(root, 'build/bundle-modules.json');
  if (!existsSync(report)) errors.push('build/bundle-modules.json missing: run vite build first.');
  else {
    const mods = read('build/bundle-modules.json');
    const procgen = mods.filter((m) => m.startsWith('src/procgen/'));
    const demo = mods.filter((m) => m.startsWith('src/demo/'));
    if (demo.length) errors.push(`Jam bundle contains demo code: ${demo.join(', ')}`);
    if (procgen.length && !profile.procgenAudio) errors.push(`Jam bundle contains procgen code, forbidden by "${profileId}": ${procgen.join(', ')}`);
    if (!existsSync(join(root, 'dist/index.html'))) errors.push('dist/index.html missing.');
  }
}

// ---- report -----------------------------------------------------------------------
for (const w of warns) console.warn(`! ${w}`);
if (errors.length) {
  console.error(`\n✗ Rules check failed for profile "${profileId}" (${profile.name}):`);
  for (const e of errors) console.error(`  - ${e}`);
  console.error(`\nRule source: ${profile.source}\n`);
  process.exit(1);
}

// ---- credits output -----------------------------------------------------------------
if (bundleMode) {
  const declaration = readFileSync(join(root, 'DECLARATION.txt'), 'utf8').trim();
  const lines = credits.map((c) => `- ${c.title ?? c.file} by ${c.author ?? 'unknown'} (${c.license})${c.source ? ` ${c.source}` : ''}`);
  const txt = [
    `${config.title}`,
    '',
    'Asset credits',
    lines.length ? lines.join('\n') : '- All assets made by the team during the jam.',
    '',
    'Starting point',
    declaration,
    '',
  ].join('\n');
  writeFileSync(join(root, 'dist/CREDITS.txt'), txt);
  mkdirSync(join(root, 'build'), { recursive: true });
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const html = [
    '<h3>Credits</h3>',
    '<ul>',
    ...(credits.length
      ? credits.map((c) => `<li>${esc(c.title ?? c.file)} by ${esc(c.author ?? 'unknown')} (${esc(c.license)})${c.source ? ` <a href="${esc(c.source)}">source</a>` : ''}</li>`)
      : ['<li>All assets made by the team during the jam.</li>']),
    '</ul>',
    '<h3>Starting point</h3>',
    `<p>${esc(declaration)}</p>`,
  ].join('\n');
  writeFileSync(join(root, 'build/itch-credits.html'), html + '\n');
}

console.log(`✓ Rules check passed: profile "${profileId}" (${profile.name}); ${files.length} asset file(s)${bundleMode ? '; bundle clean; wrote dist/CREDITS.txt + build/itch-credits.html' : ''}.`);
