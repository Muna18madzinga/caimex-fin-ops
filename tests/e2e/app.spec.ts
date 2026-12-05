import { test, expect, type Page } from '@playwright/test';

const errors: string[] = [];

async function open(page: Page, route: string) {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${route}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`${route}: ${e.message}`));
  await page.goto('/');
  const links: Record<string, string> = {
    '/usage': 'Usage analytics',
    '/agents': 'Agent intelligence',
    '/investigation': 'Cost investigation',
    '/optimisation': 'Optimisation centre',
    '/forecast': 'Forecast & budgets',
    '/roi': 'AI return on investment',
    '/reports': 'Reports & audit',
    '/settings': 'Settings & integrations',
  };
  const path = route.split('?')[0]!;
  if (path !== '/') await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: links[path]! }).click();
  const selectedOpportunity = new URLSearchParams(route.split('?')[1] ?? '').get('id');
  if (selectedOpportunity) await page.getByRole('button').filter({ hasText: selectedOpportunity }).first().click();
}

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

test.afterEach(() => {
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('navigates between all seven modules', async ({ page }) => {
  await open(page, '/');
  const pages: [string, string][] = [
    ['Usage analytics', 'Usage analytics'],
    ['Agent intelligence', 'Agent intelligence'],
    ['Cost investigation', 'Autonomous cost investigation'],
    ['Optimisation centre', 'Optimisation centre'],
    ['Forecast & budgets', 'Forecast and budgets'],
    ['AI return on investment', 'AI return on investment'],
    ['Executive overview', 'Executive overview'],
  ];
  for (const [link, heading] of pages) {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: link }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
});

test('overview totals reconcile with usage analytics and react to the period filter', async ({ page }) => {
  await open(page, '/');
  const total = page.locator('text=Total AI expenditure').locator('..').locator('..');
  await expect(total).toContainText('$249.6k');
  await page.getByRole('radio', { name: '12 months' }).click();
  await expect(total).toContainText('$1.79M');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Usage analytics' }).click();
  await expect(page.locator('text=Model spend').first().locator('..').locator('..')).toContainText('$1.79M');
});

test('usage filters, pagination and the transaction drawer work', async ({ page }) => {
  await open(page, '/usage');
  await page.getByRole('button', { name: 'Anthropic' }).click();
  const models = page.locator('section', { hasText: 'Provider and model comparison' });
  await expect(models).toContainText('Claude Opus 5.5');
  await expect(models).not.toContainText('GPT-6 Astra');
  await page.getByLabel('Agent').selectOption({ label: 'Contract Review Agent' });
  await expect(page.locator('section', { hasText: 'Usage records' })).toContainText('Contract Review Agent');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Page 2 of')).toBeVisible();
  await page.locator('section', { hasText: 'Usage records' }).locator('tbody tr').first().click();
  await expect(page.getByRole('heading', { name: /Contract Review Agent,/ })).toBeVisible();
  await expect(page.getByText('Cost calculation')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(models).toContainText('GPT-6 Astra');
});

test('investigation runs, waits for approval, executes in sandbox and verifies', async ({ page }) => {
  await open(page, '/investigation');
  await page.getByRole('button', { name: 'Run investigation' }).first().click();
  await expect(page.getByText('Waiting for FinOps Lead')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /Execute/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Approve selected \(2\)/ }).click();
  await page.getByRole('button', { name: /Execute 2 approved policies in sandbox/ }).click();
  await expect(page.getByText('Verified saving')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('No provider configuration was changed.').first()).toBeVisible();

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Optimisation centre' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /Route Support Triage Agent/ })).toBeVisible();
  await expect(page.locator('main')).toContainText('Verified by replay');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Forecast & budgets' }).click();
  await expect(page.getByRole('checkbox', { name: /Route Support Triage Agent/ })).toBeChecked();
});

test('an optimisation can be rejected with an audit comment', async ({ page }) => {
  await open(page, '/optimisation?id=OPT-0011');
  await page.getByPlaceholder('Optional').fill('Close process needs same-day results');
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(page.getByText('Rejected by Amara Okafor (FinOps Lead): “Close process needs same-day results”')).toBeVisible();
  await expect(page.locator('section', { hasText: 'Optimisation history' })).toContainText('Rejected OPT-0011');
});

test('editing a budget re-plans the department outlook', async ({ page }) => {
  await open(page, '/forecast');
  const row = page.locator('tr', { hasText: 'Customer Support' }).first();
  await expect(row).toContainText('Over budget');
  const input = page.getByLabel('support budget for 2026-12');
  await input.fill('90000');
  await input.press('Enter');
  await expect(row).toContainText('On track');
});

test('notifications open, link and can be marked read', async ({ page }) => {
  await open(page, '/');
  const bell = page.getByRole('button', { name: /Notifications, \d+ unread/ });
  await bell.click();
  const dialog = page.getByRole('dialog', { name: 'Notifications' });
  await expect(dialog).toContainText('optimisations awaiting approval');
  await dialog.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByRole('button', { name: 'Notifications, 0 unread' })).toBeVisible();
});

test('agent drawer shows model history and anomaly link', async ({ page }) => {
  await open(page, '/agents');
  await page.locator('tr', { hasText: 'Support Triage Agent' }).first().click();
  await expect(page.getByText('Model history')).toBeVisible();
  await expect(page.getByText('Support Copilot v2 release set the default model')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Optimisation Agent/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Optimisation Agent activity' })).toBeVisible();
  await expect(page.locator('section', { hasText: 'Optimisation Agent activity' })).toContainText('Proposed OPT-0012');
});

test('ROI separates measured and estimated figures', async ({ page }) => {
  await open(page, '/roi');
  await expect(page.getByText('Measured').first()).toBeVisible();
  await expect(page.getByText('Estimated').first()).toBeVisible();
  await expect(page.locator('section', { hasText: 'ROI by use case' })).toContainText('Ticket classification and routing');
});

test('mobile layout exposes navigation through the menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/');
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'AI return on investment' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'AI return on investment' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
