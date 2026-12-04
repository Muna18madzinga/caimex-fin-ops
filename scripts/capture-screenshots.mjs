/**
 * Captures the seven Devpost screenshots from the running application and builds
 * an internal contact sheet.
 *
 * Prerequisites (two terminals):
 *   npm run start:api          # API on :8787
 *   npm run build && npm run preview   # app on :4173
 * Then: npm run screenshots
 *
 * Env: BASE_URL (default http://localhost:4173), CHROME_PATH (default /usr/bin/google-chrome)
 */
import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = path.resolve('artifacts/devpost/screenshots');
const SHEET = path.resolve('artifacts/devpost/contact-sheet.png');
const VIEWPORT = { width: 1440, height: 960 };

const SHOTS = [
  { file: '01-executive-dashboard.png', title: 'Executive overview', route: '/' },
  { file: '02-ai-agent-intelligence.png', title: 'AI agent intelligence', route: '/agents' },
  { file: '03-ai-usage-analytics.png', title: 'AI usage analytics', route: '/usage' },
  { file: '04-autonomous-investigation.png', title: 'Autonomous cost investigation', route: '/investigation', prepare: runInvestigation },
  { file: '05-forecasting-budget.png', title: 'Forecasting and budget management', route: '/forecast' },
  { file: '06-ai-roi-analytics.png', title: 'AI return on investment', route: '/roi' },
  { file: '07-optimisation-centre.png', title: 'Optimisation centre', route: '/optimisation?id=OPT-0012' },
];

async function runInvestigation(page) {
  await page.getByRole('button', { name: 'Run investigation' }).first().click();
  await page.getByRole('button', { name: /Approve selected/ }).waitFor({ timeout: 20000 });
  await page.getByPlaceholder(/Approved for the support release/).fill('Approved for the Monday support release');
  await page.getByRole('button', { name: /Approve selected/ }).click();
  await page.getByRole('button', { name: /Execute 2 approved policies in sandbox/ }).click();
  await page.getByText('Verified saving').waitFor({ timeout: 15000 });
  // Show the decision analysis for the screenshot; the timeline shows every step as complete.
  await page.getByRole('button', { name: /Alternative models analysed/ }).click();
  await page.getByText('Recommended policy: tiered routing').waitFor();
}

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => !document.querySelector('[role="status"]'));
  await page.waitForFunction(() => document.querySelectorAll('.recharts-surface').length === 0 || [...document.querySelectorAll('.recharts-surface')].every((s) => s.getBoundingClientRect().width > 0));
  await page.evaluate(() => {
    document.activeElement instanceof HTMLElement && document.activeElement.blur();
    window.scrollTo(0, 0);
  });
  await page.mouse.move(VIEWPORT.width - 2, VIEWPORT.height - 2);
  await page.waitForTimeout(500);
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, colorScheme: 'dark' });
const page = await context.newPage();
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('response', (r) => r.status() >= 400 && problems.push(`http ${r.status()}: ${r.url()}`));

await mkdir(OUT, { recursive: true });
await page.goto(BASE);
await page.evaluate(() => localStorage.clear());

for (const s of SHOTS) {
  await page.goto(`${BASE}/#${s.route}`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { level: 1 }).waitFor();
  if (s.prepare) await s.prepare(page);
  await settle(page);
  await page.screenshot({ path: path.join(OUT, s.file) });
  console.log(`captured ${s.file}`);
}

// Contact sheet for internal review (not for submission).
const tiles = await Promise.all(
  SHOTS.map(async (s) => ({ ...s, data: (await readFile(path.join(OUT, s.file))).toString('base64') })),
);
const html = `<!doctype html><html><head><style>
  body{margin:0;background:#050915;font-family:system-ui,sans-serif;color:#e8ecf8;padding:40px}
  h1{font-size:22px;margin:0 0 4px} p{color:#9aa5c9;margin:0 0 28px;font-size:14px}
  .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:28px}
  figure{margin:0} img{width:100%;border-radius:10px;border:1px solid rgb(148 163 233 / .2);display:block}
  figcaption{margin-top:8px;font-size:13px;color:#9aa5c9}
</style></head><body>
<h1>CAIMEX AI FinOps: Devpost screenshots</h1>
<p>Internal contact sheet. Each image was captured from the running application at 1440 × 960.</p>
<div class="grid">${tiles.map((t) => `<figure><img src="data:image/png;base64,${t.data}"><figcaption>${t.file}: ${t.title}</figcaption></figure>`).join('')}</div>
</body></html>`;
const tmp = path.resolve('artifacts/devpost/.contact-sheet.html');
await writeFile(tmp, html);
const sheet = await context.newPage();
await sheet.setViewportSize({ width: 1800, height: 1000 });
await sheet.goto(`file://${tmp}`);
await sheet.screenshot({ path: SHEET, fullPage: true });
console.log('captured contact-sheet.png');

await browser.close();
if (problems.length) {
  console.error('Problems during capture:\n' + problems.join('\n'));
  process.exit(1);
}
