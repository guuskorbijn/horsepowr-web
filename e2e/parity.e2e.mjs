// Parity smoke tests (Playwright) against a LOCAL stack seeded by
// e2e/seed-parity.mjs. Not part of `npm test`.
//
//   node e2e/seed-parity.mjs && node e2e/parity.e2e.mjs   (app on BASE, default http://127.0.0.1:3100)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:3100';
const OUT = process.env.E2E_OUT ?? './e2e-out/parity';
const PASSWORD = 'Parity-local-only-1';
mkdirSync(OUT, { recursive: true });

const results = [];
const consoleErrors = [];
/** Waits until `locator` matches at least one element; false on timeout. */
const appears = (locator, timeout = 15000) => locator.first().waitFor({ timeout }).then(() => true, () => false);
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

async function login(browser, role) {
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  // Hard guard: the run must never talk to a hosted Supabase.
  page.on('request', (req) => {
    const host = new URL(req.url()).hostname;
    if (host.endsWith('supabase.co')) throw new Error(`refusing: request to ${host}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('webpack-hmr')) consoleErrors.push(`${role}: ${msg.text().slice(0, 300)}`);
  });
  page.on('pageerror', (err) => consoleErrors.push(`${role}: ${err.message.slice(0, 300)}`));
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('#email', `${role}@parity.local`);
  await page.fill('#password', PASSWORD);
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60000 });
  return { context, page };
}

const SUITES = [];
export const suite = (name, fn) => SUITES.push({ name, fn });

// ---------------------------------------------------------------- planning
suite('planning board', async (browser) => {
  const { page, context } = await login(browser, 'trainer');
  const t0 = Date.now();
  await page.goto(`${BASE}/planning`, { waitUntil: 'networkidle' });
  const rows = await page.locator('[data-testid=planning-board] tbody tr').count();
  check('board renders 42 horses (+ stable row)', rows >= 42, `${rows} rows, ${Date.now() - t0} ms incl. load`);
  const chips = await page.locator('[data-testid=planning-board] button[data-status]').count();
  check('board shows chips for the week', chips > 200, `${chips} chips`);
  await page.screenshot({ path: `${OUT}/planning-board.png`, fullPage: false });

  // Quick add in an empty Sunday cell of horse 02.
  const row = page.locator('tbody tr', { hasText: 'Demo Horse 02' });
  await row.locator('td').nth(6).click();
  await page.selectOption('#qa-type', { label: 'Jumping' });
  await page.fill('#qa-time', '10:00');
  await page.getByRole('button', { name: /^Add$/ }).click();
  await page.waitForSelector('text=Added.', { timeout: 15000 });
  check('quick add creates an item', await appears(row.locator('td').nth(6).locator('button[data-status]')));

  // Not done with a reason on horse 03's Wednesday item.
  const row3 = page.locator('tbody tr', { hasText: 'Demo Horse 03' });
  await row3.locator('td').nth(2).locator('button[data-status]').first().click();
  await page.getByRole('radio', { name: 'Ground' }).click();
  await page.getByRole('button', { name: 'Mark not done' }).click();
  await page.waitForSelector('text=Saved.', { timeout: 15000 });
  check('not done with reason is saved', await appears(row3.locator('td').nth(2).locator('button[data-status=not_done]')));

  // Filter by person persists after reload.
  await page.selectOption('select[aria-label=Person]', { label: 'Rider Alpha' });
  await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith('planning:filters:v1:') && localStorage.getItem(k)?.includes('"personId":"0a11ce00')));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('select[aria-label=Person]')?.value !== '', null, { timeout: 10000 }).catch(() => undefined);
  const filtered = await page.locator('select[aria-label=Person]').inputValue();
  check('person filter is remembered', filtered !== '');
  await page.selectOption('select[aria-label=Person]', '');

  // Rider board.
  await page.goto(`${BASE}/planning/people`, { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'Rider Bravo' }).click();
  await page.waitForURL(/\/planning\/people\/.+/);
  const listed = await appears(page.locator('[data-testid=rider-item]'));
  const riderItems = await page.locator('[data-testid=rider-item]').count();
  check('rider board lists the person week', listed && riderItems > 0, `${riderItems} items`);
  // Tick one item done from the rider board.
  const before = await page.getByRole('button', { name: 'Mark done' }).count();
  await page.getByRole('button', { name: 'Mark done' }).first().click();
  await page.waitForSelector('text=Updated', { timeout: 15000 }).catch(() => undefined);
  await page.waitForFunction((n) => document.querySelectorAll('button').length > 0 && [...document.querySelectorAll('button')].filter((b) => b.textContent === 'Mark done').length < n, before, { timeout: 15000 }).catch(() => undefined);
  check('rider board marks an item done', (await page.getByRole('button', { name: 'Mark done' }).count()) < before);
  await page.screenshot({ path: `${OUT}/rider-board.png` });
  await context.close();

  const owner = await login(browser, 'owner');
  await owner.page.goto(`${BASE}/planning`, { waitUntil: 'networkidle' });
  const ownerRows = await owner.page.locator('[data-testid=planning-board] tbody tr').count();
  check('owner sees only own horses, read-only', ownerRows <= 3 && (await owner.page.locator('input[type=checkbox]').count()) === 0, `${ownerRows} rows`);
  await owner.context.close();
});

async function main() {
  const only = process.argv[2];
  const browser = await chromium.launch();
  try {
    for (const s of SUITES) {
      if (only && s.name !== only) continue;
      try {
        await s.fn(browser);
      } catch (err) {
        check(`${s.name}: no crash`, false, err instanceof Error ? err.message.split('\n')[0] : String(err));
      }
    }
  } finally {
    await browser.close();
  }
  if (consoleErrors.length > 0) console.log(`\nconsole errors:\n${[...new Set(consoleErrors)].join('\n')}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed === 0 ? 0 : 1);
}

void main();
