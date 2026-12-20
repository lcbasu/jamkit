import { defineConfig, devices } from '@playwright/test';

// Tests run against the production builds (what itch serves), in a
// mobile-portrait viewport with touch, plus one desktop project.
export default defineConfig({
  testDir: 'tests',
  timeout: 30_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { trace: 'retain-on-failure' },
  webServer: [
    { command: 'npx vite preview --port 4173 --strictPort --bypass-lock', port: 4173, reuseExistingServer: !process.env.CI },
    { command: 'npx vite preview --outDir dist-demo --port 4174 --strictPort --bypass-lock', port: 4174, reuseExistingServer: !process.env.CI },
  ],
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
});
