import { expect, test } from '@playwright/test';

const token = process.env.CAIMEX_DEMO_TOKEN ?? '';
const headers = { 'x-caimex-token': token };

test('connected overview and governed sandbox survive a reload', async ({ page, request }) => {
  const health = await request.get('/api/v1/health');
  expect(health.ok()).toBeTruthy();

  const denied = await request.post('/api/v1/governance/proposals/OPT-0012/execute', { data: {} });
  expect(denied.status()).toBe(401);

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Could not connect to CAIMEX' })).toBeVisible();
  await page.getByLabel('Access token (if required)').fill(token);
  await page.getByRole('button', { name: 'Retry connection' }).click();
  await expect(page.getByRole('heading', { name: 'Executive overview' })).toBeVisible();

  const summary = await request.get('/api/v1/summary');
  expect((await summary.json()).totals.cost).toBeGreaterThan(0);

  const proposal = '/api/v1/governance/proposals/OPT-0012';
  expect((await request.post(`${proposal}/execute`, { data: {}, headers })).status()).toBe(409);
  expect((await request.post(`${proposal}/approve`, { data: { comment: 'Connected smoke test' }, headers })).ok()).toBeTruthy();
  expect((await request.post(`${proposal}/execute`, { data: {}, headers })).ok()).toBeTruthy();
  expect((await request.post(`${proposal}/verify`, { data: {}, headers })).ok()).toBeTruthy();

  const state = await request.get('/api/v1/governance/state', { headers });
  const governance = await state.json();
  expect(governance.opp['OPT-0012'].status).toBe('verified');
  expect(governance.opp['OPT-0012'].replay.requests).toBeGreaterThan(0);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Could not connect to CAIMEX' })).toBeVisible();
  await page.getByLabel('Access token (if required)').fill(token);
  await page.getByRole('button', { name: 'Retry connection' }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Optimisation centre' }).click();
  await expect(page.getByRole('heading', { name: 'Optimisation centre' })).toBeVisible();
  await expect(page.locator('main')).toContainText('Verified');
});
