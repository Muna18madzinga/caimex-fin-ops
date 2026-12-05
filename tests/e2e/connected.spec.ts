import { expect, test } from '@playwright/test';

const token = process.env.CAIMEX_DEMO_TOKEN ?? '';
const headers = { 'x-caimex-token': token };

async function connect(page: import('@playwright/test').Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Could not connect to CAIMEX' })).toBeVisible();
  await page.getByLabel('Access token (if required)').fill(token);
  await page.getByRole('button', { name: 'Retry connection' }).click();
  await expect(page.getByRole('heading', { name: 'Executive overview' })).toBeVisible();
}

test('investigation, approvals, audit, settings and mobile navigation work end to end', async ({ page, request }) => {
  expect(token).not.toBe('');
  expect((await request.get('/api/v1/health')).ok()).toBeTruthy();

  const denied = await request.post('/api/v1/governance/proposals/OPT-0012/approve', { data: {} });
  expect(denied.status()).toBe(401);
  await connect(page);

  const summary = await request.get('/api/v1/summary');
  expect((await summary.json()).totals.cost).toBeGreaterThan(0);

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Cost investigation' }).click();
  await page.getByRole('button', { name: 'Run investigation' }).click();
  await expect(page.getByRole('heading', { name: 'Completed stages' })).toBeVisible();
  await expect(page.getByText(/Investigation for/)).toBeVisible();
  await expect(page.getByText('Usage retrieved')).toBeVisible();

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Reports & audit' }).click();
  await expect(page.getByRole('heading', { name: 'Reports & audit' })).toBeVisible();
  await expect(page.getByText('Saved investigations')).toBeVisible();
  await expect(page.locator('main')).toContainText('2026-11');

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Settings & integrations' }).click();
  await expect(page.getByRole('heading', { name: 'Settings & integrations' })).toBeVisible();
  await expect(page.locator('main')).toContainText('API connected');

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Optimisation centre' }).click();
  await page.getByRole('button').filter({ hasText: 'OPT-0012' }).first().click();
  await page.getByLabel('Comment for the audit log').fill('Connected browser approval');
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('button', { name: 'Execute in sandbox' }).click();
  await page.getByRole('button', { name: 'Verify by replay' }).click();
  await expect(page.getByText(/estimated savings over/)).toBeVisible();

  const state = await request.get('/api/v1/governance/state', { headers });
  const governance = await state.json();
  expect(governance.opp['OPT-0012'].status).toBe('verified');
  expect(governance.opp['OPT-0012'].replay.requests).toBeGreaterThan(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { name: 'Optimisation centre' })).toBeVisible();
  await page.getByRole('button', { name: 'Open menu' }).click();
  const navigation = page.getByRole('navigation', { name: 'Main' });
  await expect(navigation.getByRole('link', { name: 'Reports & audit' })).toBeVisible();
  await navigation.getByRole('link', { name: 'Reports & audit' }).click();
  await expect(page.getByRole('heading', { name: 'Reports & audit' })).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 960 });
  await page.reload();
  await connect(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Optimisation centre' }).click();
  await expect(page.locator('main')).toContainText('Verified');
});
