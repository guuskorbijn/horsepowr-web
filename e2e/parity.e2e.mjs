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

/**
 * Marks the current document; `stillSameDocument` is true only if no reload or
 * hard navigation happened since — a saved value must show WITHOUT a reload.
 */
const markDocument = (page) => page.evaluate(() => { window.__e2eNoReload = true; });
const stillSameDocument = (page) => page.evaluate(() => window.__e2eNoReload === true);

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

// ---------------------------------------------------------------- health
const HORSE_01 = '0a11ce00-0000-4000-8000-000000001000';
suite('health', async (browser) => {
  const { page, context } = await login(browser, 'staff');
  await page.goto(`${BASE}/horses/${HORSE_01}`, { waitUntil: 'networkidle' });
  const list = page.locator('[data-testid=health-list] > li');
  await appears(list);
  check('timeline lists the seeded records', (await list.count()) >= 3, `${await list.count()} records`);
  check('medication detail shown', await appears(page.locator('text=Product A · 10 ml · Oral')));
  check('expiry shown', await appears(page.locator('text=/Expires in \\d+ d/')));
  await page.selectOption('#health-group', 'medication');
  check('group filter narrows the list', (await list.count()) === 1);
  await page.selectOption('#health-group', 'all');

  // Staff records a soundness check (daily work, v0.3).
  await page.getByRole('button', { name: /^Add$/ }).first().click();
  await page.selectOption('#health-kind', 'soundness_check');
  await page.fill('#health-title', 'E2E trot-up');
  await page.selectOption('#health-soundness', 'lame');
  await page.selectOption('#health-leg', 'lf');
  await page.fill('#health-url', 'https://example.test/clip');
  await page.getByRole('button', { name: 'Save' }).click();
  check('soundness check saved with leg and link', await appears(page.locator('text=/E2E trot-up/')) && (await appears(page.locator('text=/Lame \\(Left fore\\)/'))));

  // Influenza: valid-until is suggested 6 months on.
  await page.getByRole('button', { name: /^Add$/ }).first().click();
  await page.selectOption('#health-kind', 'vaccination_influenza');
  const suggested = await page.inputValue('#health-valid');
  check('influenza suggests valid-until', /^\d{4}-\d{2}-\d{2}$/.test(suggested), suggested);
  // Farrier with a repeat plans a recurring agenda item.
  await page.selectOption('#health-kind', 'farrier');
  await page.fill('#health-title', 'E2E farrier');
  await page.fill('#health-repeat', '6');
  await page.getByRole('button', { name: 'Save' }).click();
  check('farrier with repeat saved', await appears(page.locator('text=E2E farrier')));
  await page.screenshot({ path: `${OUT}/health.png`, fullPage: true });
  await context.close();

  const owner = await login(browser, 'owner');
  await owner.page.goto(`${BASE}/horses/${HORSE_01}`, { waitUntil: 'networkidle' });
  await appears(owner.page.locator('[data-testid=health-list]'));
  check('owner reads health, cannot add', (await owner.page.locator('[data-testid=health-list] > li').count()) >= 3 && (await owner.page.getByRole('button', { name: /^Add$/ }).count()) === 0);
  await owner.context.close();
});

// ---------------------------------------------------------------- documents
suite('documents', async (browser) => {
  const { page, context } = await login(browser, 'staff');
  await page.goto(`${BASE}/horses/${HORSE_01}`, { waitUntil: 'networkidle' });
  const rows = page.locator('[data-testid=document-list] > li');
  const before = await rows.count();
  await page.getByRole('button', { name: /^Add$/ }).nth(1).click();
  await page.setInputFiles('#document-file', { name: 'synthetic passport.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% synthetic\n') });
  await page.fill('#document-title', 'E2E passport');
  await markDocument(page);
  await page.getByRole('button', { name: 'Upload' }).click();
  check('upload adds the document (no reload)', (await appears(page.locator('text=E2E passport'))) && (await stillSameDocument(page)), `${before} before`);

  // A wrong type is refused before upload.
  await page.getByRole('button', { name: /^Add$/ }).nth(1).click();
  await page.setInputFiles('#document-file', { name: 'tool.exe', mimeType: 'application/x-msdownload', buffer: Buffer.from('MZ') });
  check('unsupported type refused', await appears(page.locator('text=This file type is not supported')) && (await page.getByRole('button', { name: 'Upload' }).isDisabled()));
  await page.getByRole('button', { name: 'Cancel' }).click();

  // Headless Chromium downloads a PDF instead of showing it, so assert on the
  // signed-link request (and that a tab was opened for it).
  const [signed] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/storage/v1/object/sign/'), { timeout: 15000 }),
    context.waitForEvent('page', { timeout: 15000 }),
    rows.filter({ hasText: 'E2E passport' }).getByRole('button', { name: 'Open' }).click(),
  ]);
  check('open uses a signed link', signed.status() === 200, signed.url().split('/sign/')[0] + '/sign/…');
  for (const extra of context.pages().slice(1)) await extra.close();
  await page.screenshot({ path: `${OUT}/documents.png` });

  await rows.filter({ hasText: 'E2E passport' }).getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('E2E passport'), null, { timeout: 15000 }).catch(() => undefined);
  check('remove hides the document (tombstone, no reload)', (await page.locator('text=E2E passport').count()) === 0 && (await stillSameDocument(page)));
  await context.close();

  const owner = await login(browser, 'owner');
  await owner.page.goto(`${BASE}/horses/${HORSE_01}`, { waitUntil: 'networkidle' });
  check('owner has no document upload', (await owner.page.getByRole('button', { name: /^Add$/ }).count()) === 0);
  await owner.context.close();
});

// ---------------------------------------------------------------- master data
suite('master data', async (browser) => {
  const { page, context } = await login(browser, 'trainer');
  await page.goto(`${BASE}/horses/${HORSE_01}`, { waitUntil: 'networkidle' });
  check('owner shown on the horse', await appears(page.locator('[data-testid=owners]', { hasText: 'Demo Owner' })));
  await page.getByRole('button', { name: 'Edit' }).first().click();
  await page.fill('#md-registeredName', 'Demo Registered Star');
  await page.fill('#md-feiId', 'ned00001');
  await page.fill('#md-sire', 'Synthetic Sire');
  await markDocument(page);
  await page.getByRole('button', { name: 'Save' }).click();
  check('master data saved (identifier upper-cased, no reload)', (await appears(page.locator('[data-testid=master-data]', { hasText: 'NED00001' }))) && (await stillSameDocument(page)));

  // Owner links (needs app migration 20261211000001: before it, a trainer
  // insert into horse_contacts hit an RLS recursion).
  {
    await page.getByRole('button', { name: 'Edit' }).first().click();
    await page.fill('#md-new-owner', 'E2E Second Owner');
    await page.getByRole('button', { name: 'Save' }).click();
    check('new owner created and linked (no reload)', (await appears(page.locator('[data-testid=owners]', { hasText: 'E2E Second Owner' }))) && (await stillSameDocument(page)));
    await page.getByRole('button', { name: 'Edit' }).first().click();
    await page.getByLabel('E2E Second Owner').uncheck();
    await page.getByRole('button', { name: 'Save' }).click();
    await page.waitForFunction(() => !document.querySelector('[data-testid=owners]')?.textContent?.includes('E2E Second Owner'), null, { timeout: 15000 }).catch(() => undefined);
    check('owner unlinked, other owner kept (no reload)', (await page.locator('[data-testid=owners]').innerText()).trim() === 'Demo Owner' && (await stillSameDocument(page)));
  }
  await page.screenshot({ path: `${OUT}/master-data.png` });
  await context.close();

  const staff = await login(browser, 'staff');
  await staff.page.goto(`${BASE}/horses/${HORSE_01}`, { waitUntil: 'networkidle' });
  await appears(staff.page.locator('[data-testid=master-data]'));
  check('staff reads master data, cannot edit', (await staff.page.getByRole('button', { name: 'Edit' }).count()) === 0);
  await staff.context.close();
});

// ---------------------------------------------------------------- report
suite('report', async (browser) => {
  const { page, context } = await login(browser, 'trainer');
  const t0 = Date.now();
  await page.goto(`${BASE}/reports/activity?preset=thisWeek`, { waitUntil: 'networkidle' });
  const rows = page.locator('[data-testid=report-table] tbody tr');
  await appears(rows);
  const all = await rows.count();
  check('report lists this week (agenda + health)', all > 200, `${all} rows, ${Date.now() - t0} ms`);
  check('nav has the report', (await page.locator('a[href="/reports/activity"]').count()) > 0);

  // One horse, health only.
  await page.selectOption('#report-kind', 'health');
  await page.getByLabel('Demo Horse 01').check();
  await page.getByRole('button', { name: 'Show' }).click();
  await page.waitForURL(/kind=health/);
  await page.waitForLoadState('networkidle');
  await appears(page.locator('[data-testid=report-summary]', { hasText: '1 horses' }));
  const health = await rows.count();
  const horses = await rows.locator('td:nth-child(3)').allInnerTexts();
  check('filter by horse + kind', health >= 1 && horses.every((h) => h === 'Demo Horse 01'), `${health} rows`);

  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.getByRole('button', { name: 'Excel (.xlsx)' }).click(),
  ]);
  const path = `${OUT}/${download.suggestedFilename()}`;
  await download.saveAs(path);
  const { readFileSync } = await import('node:fs');
  const bytes = readFileSync(path);
  check('xlsx downloads as a zip', /^activity-report-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.xlsx$/.test(download.suggestedFilename()) && bytes[0] === 0x50 && bytes[1] === 0x4b, `${download.suggestedFilename()} ${bytes.length} B`);
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: `${OUT}/activity-report.pdf` });
  await page.emulateMedia({ media: 'screen' });
  check('print stylesheet renders a PDF', readFileSync(`${OUT}/activity-report.pdf`).length > 1000);
  await page.screenshot({ path: `${OUT}/report.png` });
  await context.close();

  const owner = await login(browser, 'owner');
  await owner.page.goto(`${BASE}/reports/activity?preset=thisWeek`, { waitUntil: 'networkidle' });
  await appears(owner.page.locator('[data-testid=report-table] tbody tr'));
  const ownerHorses = new Set(await owner.page.locator('[data-testid=report-table] tbody tr td:nth-child(3)').allInnerTexts());
  check('owner report only has own horses', ownerHorses.size > 0 && [...ownerHorses].every((h) => h === 'Demo Horse 01' || h === 'Demo Horse 02'), [...ownerHorses].join(', '));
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
