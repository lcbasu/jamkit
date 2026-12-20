#!/usr/bin/env node
// Capture itch-page media with Playwright: portrait screenshots, a cover
// image, and an animated GIF (needs ffmpeg on PATH for cover + GIF).
//
//   npm run capture                         # jam build (dist/), 12 s
//   npm run capture -- --demo               # demo build (dist-demo/)
//   npm run capture -- --url https://…      # any URL (e.g. your itch page's iframe src)
//   npm run capture -- --seconds 20 --shots 6 --out captures --gif-width 360
//   npm run capture -- --taps "360,700;200,500"   # taps to perform while recording
//
// Output (captures/ by default):
//   shot-01.png …   720x1280 screenshots (itch screenshots)
//   cover.png       630x500 crop (itch cover image size)
//   capture.gif     looping GIF of the run
//   capture.webm    raw video

import { chromium } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, statSync, renameSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const flag = (name) => args.includes(`--${name}`);

const root = new URL('..', import.meta.url).pathname;
const demo = flag('demo');
const seconds = Number(opt('seconds', demo ? 14 : 12));
const shots = Number(opt('shots', 4));
const out = join(root, opt('out', 'captures'));
const gifWidth = Number(opt('gif-width', 360));
const gifFps = Number(opt('gif-fps', 15));
const taps = (opt('taps', '360,700') || '')
  .split(';')
  .filter(Boolean)
  .map((p) => p.split(',').map(Number));
let url = opt('url', null);

mkdirSync(out, { recursive: true });
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

let server = null;
if (!url) {
  const dir = demo ? 'dist-demo' : 'dist';
  if (!existsSync(join(root, dir, 'index.html'))) {
    console.error(`✗ ${dir}/index.html missing. Run "npm run ${demo ? 'build:demo' : 'build'}" first.`);
    process.exit(1);
  }
  server = spawn('npx', ['vite', 'preview', '--outDir', dir, '--port', '4180', '--strictPort', '--bypass-lock'], { cwd: root, stdio: 'ignore' });
  url = 'http://localhost:4180/';
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(url)).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}

const browser = await chromium.launch();
const videoDir = join(out, '.video');
const context = await browser.newContext({
  viewport: { width: 360, height: 640 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  recordVideo: { dir: videoDir, size: { width: 720, height: 1280 } },
});
const page = await context.newPage();
await page.goto(url);
await page.waitForTimeout(600);

const box = await page.locator('canvas').first().boundingBox();
const toPage = ([x, y]) => ({ x: box.x + (x / 720) * box.width, y: box.y + (y / 1280) * box.height });

const start = Date.now();
const shotEvery = (seconds * 1000) / (shots + 1);
let shot = 0;
let tapIdx = 0;
while (Date.now() - start < seconds * 1000) {
  const t = Date.now() - start;
  if (taps.length && t > (tapIdx + 1) * 1500 && tapIdx < taps.length) {
    const p = toPage(taps[tapIdx++]);
    await page.touchscreen.tap(p.x, p.y);
  }
  if (shot < shots && t >= (shot + 1) * shotEvery) {
    shot++;
    await page.screenshot({ path: join(out, `shot-${String(shot).padStart(2, '0')}.png`) });
  }
  await page.waitForTimeout(50);
}

await context.close();
await browser.close();
server?.kill();

const webm = readdirSync(videoDir).find((f) => f.endsWith('.webm'));
renameSync(join(videoDir, webm), join(out, 'capture.webm'));
rmSync(videoDir, { recursive: true, force: true });

if (hasFfmpeg) {
  const ff = (a) => spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' });
  // Cover: scale to 630 wide and crop the middle 500 px.
  ff(['-i', join(out, 'shot-01.png'), '-vf', 'scale=630:-1,crop=630:500', join(out, 'cover.png')]);
  // GIF: skip the first 0.6 s (page load), two-pass palette for clean colours.
  ff([
    '-ss', '0.6', '-i', join(out, 'capture.webm'),
    '-vf', `fps=${gifFps},scale=${gifWidth}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
    '-loop', '0', join(out, 'capture.gif'),
  ]);
} else {
  console.warn('! ffmpeg not found: skipped cover.png and capture.gif (brew install ffmpeg).');
}

const size = (f) => (existsSync(join(out, f)) ? `${(statSync(join(out, f)).size / 1024).toFixed(0)} KB` : 'skipped');
console.log(`✓ Captured to ${out}`);
console.log(`  screenshots: ${shot} x 720x1280`);
console.log(`  cover.png:   ${size('cover.png')}`);
console.log(`  capture.gif: ${size('capture.gif')}`);
console.log(`  capture.webm: ${size('capture.webm')}`);
