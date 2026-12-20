import { expect, type Page } from '@playwright/test';

export const JAM = 'http://localhost:4173/';
export const DEMO = 'http://localhost:4174/';

/** Convert design-space (720x1280) coordinates to page coordinates. */
export async function toPage(page: Page, x: number, y: number) {
  const r = await page.locator('#game').boundingBox();
  if (!r) throw new Error('canvas not visible');
  return { x: r.x + (x / 720) * r.width, y: r.y + (y / 1280) * r.height };
}

/** Tap (touch projects) or click (desktop) at a design-space point. */
export async function press(page: Page, x: number, y: number) {
  const p = await toPage(page, x, y);
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

export const scene = (page: Page) => page.evaluate(() => (window as any).__jamkit?.scene());
export async function expectScene(page: Page, name: string) {
  await expect.poll(() => scene(page), { timeout: 5000 }).toBe(name);
  await page.waitForTimeout(350); // let the fade finish so input is accepted
}

export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}
