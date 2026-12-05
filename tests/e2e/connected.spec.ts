import { expect, test } from '@playwright/test';

const setupToken = process.env.CAIMEX_BOOTSTRAP_TOKEN ?? '';
const admin = { organization: 'Nexus Browser Test', email: 'admin@nexus.example.com', password: 'CAIMEX-browser-password-2026' };

async function signIn(page: import('@playwright/test').Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in to CAIMEX' })).toBeVisible();
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Executive overview' })).toBeVisible();
}

test('investigation, approvals, audit, settings and mobile navigation work end to end', async ({ page, request }) => {
  expect(setupToken.length).toBeGreaterThanOrEqual(32);
  expect((await request.get('/api/v1/health')).ok()).toBeTruthy();

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in to CAIMEX' })).toBeVisible();
  await page.getByRole('button', { name: 'Set up a new organisation' }).click();
  await page.getByLabel('Organisation name').fill(admin.organization);
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  await page.getByLabel('One-time setup token').fill(setupToken);
  await page.getByRole('button', { name: 'Create organisation administrator' }).click();
  await expect(page.getByRole('heading', { name: 'Executive overview' })).toBeVisible();

  const adminLogin = await request.post('/api/v1/auth/login', { data: { email: admin.email, password: admin.password } });
  expect(adminLogin.ok()).toBeTruthy();
  const adminToken = (await adminLogin.json()).access_token as string;
  const adminHeaders = { Authorization: `Bearer ${adminToken}` };

  // A fresh tab starts without the first tab's sessionStorage token and exercises the login form.
  const loginPage = await page.context().newPage();
  await signIn(loginPage);
  await loginPage.reload();
  await expect(loginPage.getByRole('heading', { name: 'Executive overview' })).toBeVisible();
  await loginPage.close();

  const missingIdentity = await request.get('/api/v1/summary');
  expect(missingIdentity.status()).toBe(401);
  expect((await request.post('/api/v1/auth/bootstrap', { data: {
    bootstrap_token: setupToken, organization: 'Second organisation', email: 'second@nexus.example.com', password: 'CAIMEX-second-password-2026',
  } })).status()).toBe(409);

  for (const [email, role] of [['auditor@nexus.example.com', 'auditor'], ['manager@nexus.example.com', 'finops_manager']] as const) {
    const created = await request.post('/api/v1/auth/users', {
      data: { email, role, password: 'CAIMEX-role-password-2026' }, headers: adminHeaders,
    });
    expect(created.status()).toBe(201);
  }
  const auditorLogin = await request.post('/api/v1/auth/login', { data: { email: 'auditor@nexus.example.com', password: 'CAIMEX-role-password-2026' } });
  const auditorHeaders = { Authorization: `Bearer ${(await auditorLogin.json()).access_token}` };
  const auditorAction = await request.post('/api/v1/governance/proposals/OPT-0012/approve', { data: {}, headers: auditorHeaders });
  expect(auditorAction.status()).toBe(403);

  const summary = await request.get('/api/v1/summary', { headers: adminHeaders });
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

  const managerLogin = await request.post('/api/v1/auth/login', { data: { email: 'manager@nexus.example.com', password: 'CAIMEX-role-password-2026' } });
  const managerHeaders = { Authorization: `Bearer ${(await managerLogin.json()).access_token}` };
  const sameApprover = await request.post('/api/v1/governance/proposals/OPT-0012/execute', { data: {}, headers: adminHeaders });
  expect(sameApprover.status()).toBe(403);
  const managerExecution = await request.post('/api/v1/governance/proposals/OPT-0012/execute', { data: {}, headers: managerHeaders });
  expect(managerExecution.ok()).toBeTruthy();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Optimisation centre' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Optimisation centre' }).click();
  await page.getByRole('button').filter({ hasText: 'OPT-0012' }).first().click();
  await page.getByRole('button', { name: 'Verify by replay' }).click();
  await expect(page.getByText(/estimated savings over/)).toBeVisible();

  const state = await request.get('/api/v1/governance/state', { headers: adminHeaders });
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
  await expect(page.getByRole('heading', { name: 'Reports & audit' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Optimisation centre' }).click();
  await expect(page.locator('main')).toContainText('Verified');
});
