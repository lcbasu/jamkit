import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { DEMO, expectScene, collectErrors, press } from './helpers';

const root = process.cwd();

test.describe('build artefacts', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'mobile', 'file checks run once'));

  test('jam bundle excludes demo and procgen code', () => {
    const mods: string[] = JSON.parse(readFileSync(join(root, 'build/bundle-modules.json'), 'utf8'));
    expect(mods.filter((m) => m.startsWith('src/demo/'))).toEqual([]);
    expect(mods.filter((m) => m.startsWith('src/procgen/'))).toEqual([]);
    const js = readdirSync(join(root, 'dist/assets')).filter((f) => f.endsWith('.js'));
    for (const f of js) expect(readFileSync(join(root, 'dist/assets', f), 'utf8')).not.toContain('DEMO SCENE');
  });

  test('zip has index.html at top level, credits, and is under 20 MB', () => {
    const dir = join(root, 'build');
    const zipName = readdirSync(dir).find((f) => f.endsWith('-html5.zip'))!;
    const buf = readFileSync(join(dir, zipName));
    expect(statSync(join(dir, zipName)).size).toBeLessThan(20 * 1024 * 1024);
    const files = Object.keys(unzipSync(buf));
    expect(files).toContain('index.html');
    expect(files).toContain('CREDITS.txt');
    expect(files.length).toBeLessThan(1000);
    // Relative asset URLs (itch serves from a nested path).
    const html = new TextDecoder().decode(unzipSync(buf)['index.html']);
    expect(html).not.toMatch(/(src|href)="\/(?!\/)/);
  });
});

test('demo build runs the showcase and unlocks audio on first tap', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(DEMO);
  await expectScene(page, 'Demo');
  await press(page, 360, 700);
  await expect.poll(() => page.evaluate(() => (window as any).__jamkit.audio())).toBe('running');
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as any).__jamkit.fps())).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});
