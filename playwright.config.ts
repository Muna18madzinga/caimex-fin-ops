import { defineConfig, devices } from '@playwright/test';

const chrome = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: 'app.spec.ts',
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1440, height: 960 },
    launchOptions: { executablePath: chrome, args: ['--no-sandbox'] },
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 960 }, launchOptions: { executablePath: chrome, args: ['--no-sandbox'] } } }],
  webServer: [
    { command: 'npx tsx server/index.ts', url: 'http://localhost:8787/api/health', reuseExistingServer: true },
    { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: true },
  ],
});
