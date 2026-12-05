import { defineConfig, devices } from '@playwright/test';

const backendPort = process.env.CAIMEX_TEST_BACKEND_PORT ?? '8000';
const nodePort = process.env.CAIMEX_TEST_NODE_PORT ?? '8787';
const webPort = process.env.CAIMEX_TEST_WEB_PORT ?? '4173';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: 'connected.spec.ts',
  timeout: 45_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 960 },
  },
  webServer: [
    { command: `python -m uvicorn backend.main:app --host 127.0.0.1 --port ${backendPort}`, url: `http://127.0.0.1:${backendPort}/api/v1/ready`, reuseExistingServer: !process.env.CI },
    { command: `tsx server/index.ts`, url: `http://127.0.0.1:${nodePort}/api/health`, reuseExistingServer: !process.env.CI, env: { PORT: nodePort, CAIMEX_BIND_HOST: '127.0.0.1' } },
    { command: `vite preview --host 127.0.0.1 --port ${webPort} --strictPort`, url: `http://127.0.0.1:${webPort}`, reuseExistingServer: !process.env.CI, env: { CAIMEX_BACKEND_URL: `http://127.0.0.1:${backendPort}`, CAIMEX_NODE_PORT: nodePort } },
  ],
});
