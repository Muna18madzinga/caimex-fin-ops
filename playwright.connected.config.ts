import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: 'connected.spec.ts',
  timeout: 45_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 960 },
  },
  webServer: [
    { command: 'python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000', url: 'http://127.0.0.1:8000/api/v1/ready', reuseExistingServer: !process.env.CI },
    { command: 'npm run start:api', url: 'http://127.0.0.1:8787/api/health', reuseExistingServer: !process.env.CI },
    { command: 'npm run preview', url: 'http://127.0.0.1:4173', reuseExistingServer: !process.env.CI },
  ],
});
