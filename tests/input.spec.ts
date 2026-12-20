import { test, expect, type Page } from '@playwright/test';
import { JAM, toPage, expectScene } from './helpers';

const gesture = (page: Page) => page.evaluate(() => (window as any).__jamkit.gesture());

// Pointer Events via the mouse cover touch too (the engine only listens to pointer events).
async function drag(page: Page, from: [number, number], to: [number, number], ms: number, steps = 8) {
  const a = await toPage(page, ...from);
  const b = await toPage(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps);
    await page.waitForTimeout(ms / steps);
  }
  await page.mouse.up();
}

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'mouse-driven pointer gestures');
  await page.goto(JAM);
  await expectScene(page, 'Title');
  await page.keyboard.press('Enter');
  await expectScene(page, 'Play');
});

test('swipe is recognised with direction', async ({ page }) => {
  await drag(page, [200, 700], [560, 700], 0, 4);
  await expect.poll(() => gesture(page)).toBe('swipe:right');
  await drag(page, [360, 900], [360, 500], 0, 4);
  await expect.poll(() => gesture(page)).toBe('swipe:up');
});

test('slow drag is a drag, not a swipe', async ({ page }) => {
  await drag(page, [200, 700], [300, 760], 900, 12);
  expect(await gesture(page)).toBe('dragstart');
});

test('hold fires after the hold delay without moving', async ({ page }) => {
  const p = await toPage(page, 360, 700);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await expect.poll(() => gesture(page)).toBe('hold');
  await page.mouse.up();
});

test('quick tap is a tap', async ({ page }) => {
  const p = await toPage(page, 360, 700);
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => gesture(page)).toBe('tap');
});
