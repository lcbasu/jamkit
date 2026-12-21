#!/usr/bin/env node
// Install a UI skin from skins/<name> into src/assets/ui and merge its
// credits into src/assets/credits.json (replacing earlier ui/ entries).
//
//   npm run skin -- kenney-ui
//
// A skin folder holds one PNG per UI role (see src/engine/sprite/image-skin.ts)
// and skin.json: { skin: {inset, scale, ...}, assets: [credits entries] }.
// skin options are written to jamkit.config.json "skin".

import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const name = process.argv[2];
const dir = name && join(root, 'skins', name);
if (!dir || !existsSync(join(dir, 'skin.json'))) {
  const known = existsSync(join(root, 'skins')) ? readdirSync(join(root, 'skins')).join(', ') : 'none';
  console.error(`Usage: npm run skin -- <name>   (available: ${known})`);
  process.exit(1);
}
const spec = JSON.parse(readFileSync(join(dir, 'skin.json'), 'utf8'));
const uiDir = join(root, 'src/assets/ui');
rmSync(uiDir, { recursive: true, force: true });
mkdirSync(uiDir, { recursive: true });
for (const a of spec.assets) copyFileSync(join(dir, a.file.replace(/^ui\//, '')), join(root, 'src/assets', a.file));

const credPath = join(root, 'src/assets/credits.json');
const creds = existsSync(credPath) ? JSON.parse(readFileSync(credPath, 'utf8')) : { assets: [] };
creds.assets = [...(creds.assets ?? []).filter((c) => !c.file.startsWith('ui/')), ...spec.assets];
writeFileSync(credPath, JSON.stringify(creds, null, 2) + '\n');

const cfgPath = join(root, 'jamkit.config.json');
const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
cfg.skin = { ...(spec.skin ?? {}) };
writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');

console.log(`✓ Installed skin "${name}": ${spec.assets.length} images in src/assets/ui, credits merged, jamkit.config.json skin set.`);
