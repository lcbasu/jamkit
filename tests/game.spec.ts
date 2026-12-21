import { test, expect } from '@playwright/test';
import { JAM, press, expectScene, collectErrors, scene } from './helpers';

// Button centres in design space (see src/scenes/*.ts).
const TITLE_PLAY = [360, 972] as const;
const TITLE_SETTINGS = [360, 1112] as const;
const PLAY_PAUSE = [648, 72] as const;
const PLAY_END = [360, 1132] as const;
const PAUSE_RESUME = [360, 522] as const;
const PAUSE_QUIT = [360, 912] as const;
const SETTINGS_SOUND = [360, 308] as const;
const SETTINGS_BACK = [360, 1112] as const;

test('boots to the title with no errors and a letterboxed 9:16 canvas', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(JAM);
  await expectScene(page, 'Title');
  const box = (await page.locator('#game').boundingBox())!;
  const vp = page.viewportSize()!;
  expect(Math.abs(box.width / box.height - 720 / 1280)).toBeLessThan(0.01);
  // Fits the viewport on one axis, centred on the other.
  expect(box.width <= vp.width + 1 && box.height <= vp.height + 1).toBe(true);
  expect(Math.max(box.width / vp.width, box.height / vp.height)).toBeGreaterThan(0.99);
  expect(Math.abs(box.x - (vp.width - box.width - box.x))).toBeLessThanOrEqual(2);
  // Backing store is DPR-scaled (crisp), capped at 2x.
  const ratio = await page.evaluate(() => {
    const c = document.getElementById('game') as HTMLCanvasElement;
    return c.width / c.getBoundingClientRect().width;
  });
  expect(ratio).toBeCloseTo(Math.min(2, await page.evaluate(() => devicePixelRatio)), 1);
  expect(errors).toEqual([]);
});

test('UI is drawn from the image skin (Kenney yellow primary button)', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(JAM);
  await expectScene(page, 'Title');
  const [r, g, b] = await page.evaluate(([x, y]) => {
    const c = document.getElementById('game') as HTMLCanvasElement;
    const k = c.width / 720;
    return Array.from(c.getContext('2d')!.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data);
  }, [TITLE_PLAY[0] - 150, TITLE_PLAY[1] + 25]);
  expect(r).toBeGreaterThan(200);
  expect(g).toBeGreaterThan(150);
  expect(b).toBeLessThan(120);
  expect(errors).toEqual([]);
});

test('title -> play -> pause -> resume -> results, high score persists', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(JAM);
  await expectScene(page, 'Title');
  await press(page, ...TITLE_PLAY);
  await expectScene(page, 'Play');

  for (let i = 0; i < 3; i++) {
    await press(page, 360, 640);
    await page.waitForTimeout(320); // keep taps apart (double-tap window)
  }
  await press(page, ...PLAY_PAUSE);
  await expectScene(page, 'Paused');
  await press(page, ...PAUSE_RESUME);
  await expectScene(page, 'Play');

  // Resume must not leak a tap into the game: score should still be 3.
  await press(page, ...PLAY_END);
  await expectScene(page, 'Results');
  await expect.poll(() => page.evaluate(() => (window as any).__jamkit.save().best)).toBe(3);

  await page.reload();
  await expectScene(page, 'Title');
  expect(await page.evaluate(() => (window as any).__jamkit.save())).toMatchObject({ best: 3, plays: 1 });
  expect(errors).toEqual([]);
});

test('keyboard: Enter starts, Escape pauses and resumes', async ({ page }) => {
  await page.goto(JAM);
  await expectScene(page, 'Title');
  await page.locator('#game').focus();
  await page.keyboard.press('Enter');
  await expectScene(page, 'Play');
  await page.keyboard.press('Escape');
  await expectScene(page, 'Paused');
  await page.keyboard.press('Escape');
  await expectScene(page, 'Play');
});

test('settings toggles persist across reloads', async ({ page }) => {
  await page.goto(JAM);
  await expectScene(page, 'Title');
  await press(page, ...TITLE_SETTINGS);
  await expectScene(page, 'Settings');
  await press(page, ...SETTINGS_SOUND);
  await expect.poll(() => page.evaluate(() => (window as any).__jamkit.settings().sound)).toBe(false);
  await press(page, ...SETTINGS_BACK);
  await expectScene(page, 'Title');
  await page.reload();
  await expectScene(page, 'Title');
  expect(await page.evaluate(() => (window as any).__jamkit.settings().sound)).toBe(false);
});

test('auto-pauses when the page loses focus', async ({ page }) => {
  await page.goto(JAM);
  await expectScene(page, 'Title');
  await press(page, ...TITLE_PLAY);
  await expectScene(page, 'Play');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expectScene(page, 'Paused');
  await press(page, ...PAUSE_QUIT);
  await expectScene(page, 'Title');
});

test('re-letterboxes on resize (portrait phone -> landscape desktop)', async ({ page }) => {
  await page.goto(JAM);
  await expectScene(page, 'Title');
  await page.setViewportSize({ width: 1200, height: 700 });
  await page.waitForTimeout(150);
  const box = (await page.locator('#game').boundingBox())!;
  expect(box.height).toBeCloseTo(700, -1);
  expect(box.x).toBeGreaterThan(300); // centred with side bars
  expect(await scene(page)).toBe('Title');
});

test('works inside a cross-origin iframe (itch.io embed)', async ({ page }) => {
  // Parent on 127.0.0.1, game on localhost: different origins, like itch's CDN iframe.
  await page.goto('http://127.0.0.1:4174/');
  await page.setContent(
    `<body style="margin:0;background:#333"><iframe id="f" src="${JAM}" style="width:360px;height:640px;border:0" allow="autoplay; fullscreen"></iframe></body>`,
  );
  const frame = page.frameLocator('#f');
  await expect(frame.locator('#game')).toBeVisible();
  const f = page.frames().find((x) => x.url().startsWith(JAM))!;
  await expect.poll(() => f.evaluate(() => (window as any).__jamkit?.scene())).toBe('Title');
  const box = (await frame.locator('#game').boundingBox())!;
  expect(box.width).toBeCloseTo(360, -1);
  // Tap Play inside the iframe.
  const x = box.x + (360 / 720) * box.width;
  const y = box.y + (972 / 1280) * box.height;
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect.poll(() => f.evaluate(() => (window as any).__jamkit.scene())).toBe('Play');
});
