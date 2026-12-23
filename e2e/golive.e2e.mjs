// Go-live release checks (Playwright) against a LOCAL stack with every app
// migration, seeded by e2e/seed-parity.mjs + e2e/seed-golive.mjs. Not part of
// `npm test`.
//
//   MOBILE_REPO=../horsepowr node e2e/seed-parity.mjs && node e2e/seed-golive.mjs
//   node e2e/golive.e2e.mjs             (app on BASE, default http://localhost:3100)
//
// 1. Every route × four roles: no HTTP 5xx, no console errors, axe 0
//    serious/critical, owner/vet see no Add/Invite/Import affordance.
// 2. F25 stable note + horse calendar, archive, invites, plan deviation, and
//    assigning one Polar ARCHIVE ride from the inbox (session + measurements).
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const BASE = process.env.BASE ?? 'http://localhost:3100';
const OUT = process.env.E2E_OUT ?? './e2e-out/golive';
const PASSWORD = 'Parity-local-only-1';
const HORSE_01 = '0a11ce00-0000-4000-8000-000000001000';
const HORSE_05 = '0a11ce00-0000-4000-8000-000000001004';
const PLANNED_SESSION = '0a11ce00-0000-4000-8000-000000009101';
const INBOX = '0a11ce00-0000-4000-8000-000000009201';
const EXERCISE = 'e2e-coach-0001';
// archiveSessionId(ORG, 'polar_coach', EXERCISE) — pinned in src/lib/deterministicId.test.ts.
const ARCHIVE_SESSION = '3629afcf-bf19-5b41-a1f3-25427821f79c';
mkdirSync(OUT, { recursive: true });

const status = JSON.parse(
  execSync('supabase status -o json', { cwd: process.env.MOBILE_REPO ?? '../horsepowr', stdio: ['ignore', 'pipe', 'ignore'] }).toString(),
);
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(String(status.API_URL))) throw new Error('refusing: not a local Supabase');
const admin = createClient(String(status.API_URL), status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const appears = (locator, timeout = 15000) => locator.first().waitFor({ timeout }).then(() => true, () => false);

async function login(browser, role) {
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const page = await context.newPage();
  const errors = [];
  page.on('request', (req) => {
    const host = new URL(req.url()).hostname;
    if (host.endsWith('supabase.co')) throw new Error(`refusing: request to ${host}`);
  });
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    // LOCAL ONLY: the stack runs without the edge runtime (kept light), so the
    // deployed polar-accesslink function answers 503 here. Nothing else is excused.
    const url = msg.location()?.url ?? '';
    if (url.includes('/functions/v1/polar-accesslink') || msg.text().includes('polar: status failed')) return;
    errors.push(msg.text().slice(0, 300));
  });
  page.on('pageerror', (err) => errors.push(err.message.slice(0, 300)));
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('#email', `${role}@parity.local`);
  await page.fill('#password', PASSWORD);
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60000 });
  return { context, page, errors };
}

async function axeSerious(page) {
  await page.addScriptTag({ content: AXE });
  const found = await page.evaluate(async () => {
    const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } });
    return r.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}×${v.nodes.length}: ${v.nodes[0]?.target?.join(' ')}`);
  });
  return found;
}

// ---------------------------------------------------------------- routes
async function routes(page) {
  await page.goto(`${BASE}/planning/people`, { waitUntil: 'networkidle' });
  const person = await page.locator('a[href^="/planning/people/"]').first().getAttribute('href').catch(() => null);
  return [
    '/', '/stable', '/agenda', '/planning', '/planning/people', ...(person ? [person] : []),
    '/horses', `/horses/${HORSE_01}`, `/horses/${HORSE_01}/agenda`, `/horses/${HORSE_01}/dossier`,
    `/horses/${HORSE_01}/calendar`, `/horses/${HORSE_01}/calendar?view=year`,
    '/sessions', `/sessions/${PLANNED_SESSION}`, '/sessions/import', '/compare', '/trends', '/competitions',
    '/contacts', '/reports/activity?preset=thisWeek', '/analyst', '/settings',
  ];
}

const WRITE_AFFORDANCE = /^\+?\s*(Add|Add horse|New|Invite|Import|Import file|Edit)\b/i;

async function sweep(browser, role) {
  const { context, page, errors } = await login(browser, role);
  const list = await routes(page);
  let bad = 0;
  for (const path of list) {
    errors.length = 0;
    let response = null;
    try {
      response = await page.goto(`${BASE}${path}`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => undefined);
    } catch (err) {
      errors.push(`navigation: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
    }
    const code = response?.status() ?? 0;
    // An owner may legitimately get 404 for a horse that is not theirs; never 5xx.
    const httpOk = code > 0 && code < 500;
    const consoleOk = errors.length === 0;
    const serious = await axeSerious(page);
    let affordanceOk = true;
    if (role === 'owner' || role === 'vet') {
      const buttons = await page.getByRole('button', { name: WRITE_AFFORDANCE }).count();
      const links = await page.getByRole('link', { name: WRITE_AFFORDANCE }).count();
      affordanceOk = buttons + links === 0;
    }
    const ok = httpOk && consoleOk && serious.length === 0 && affordanceOk;
    if (!ok) {
      bad++;
      check(`${role} ${path}`, false, [
        httpOk ? '' : `HTTP ${code}`,
        consoleOk ? '' : `console: ${errors.join(' | ')}`,
        serious.length ? `axe: ${serious.join('; ')}` : '',
        affordanceOk ? '' : 'write affordance shown',
      ].filter(Boolean).join(' · '));
    }
  }
  check(`${role}: ${list.length} routes — no 5xx, no console errors, axe 0 serious/critical${role === 'owner' || role === 'vet' ? ', no Add' : ''}`, bad === 0, `${bad} failing`);
  await context.close();
}

// ---------------------------------------------------------------- features
async function stableNotes(browser) {
  const body = `E2E week note ${Date.now()}`;
  const { context, page } = await login(browser, 'trainer');
  await page.goto(`${BASE}/planning`, { waitUntil: 'networkidle' });
  const week = page.locator('section', { has: page.getByRole('heading', { name: 'Note for this week' }) });
  await week.getByRole('button', { name: /^(Add|Edit): Note for this week$/ }).click();
  await week.locator('textarea').fill(body);
  await week.getByRole('button', { name: 'Save' }).click();
  check('trainer writes the week note on the board', await appears(page.locator('[data-testid=stable-note-week-body]', { hasText: body })));
  const day = page.locator('section', { has: page.getByRole('heading', { name: /^Note for / }) }).last();
  await day.getByRole('button', { name: /^(Add|Edit): Note for / }).click();
  await day.locator('textarea').fill('E2E day note');
  await day.getByRole('button', { name: 'Save' }).click();
  check('trainer writes a day note', await appears(page.locator('[data-testid=stable-note-day-body]', { hasText: 'E2E day note' })));
  await page.screenshot({ path: `${OUT}/stable-note.png` });
  await context.close();

  const staff = await login(browser, 'staff');
  await staff.page.goto(`${BASE}/planning`, { waitUntil: 'networkidle' });
  check('staff reads the week note and may edit', await appears(staff.page.locator('[data-testid=stable-note-week-body]', { hasText: body })) &&
    (await staff.page.getByRole('button', { name: /^Edit: Note for/ }).count()) > 0);
  await staff.context.close();

  const vet = await login(browser, 'vet');
  await vet.page.goto(`${BASE}/planning`, { waitUntil: 'networkidle' });
  check('vet reads the note, no edit', await appears(vet.page.locator('[data-testid=stable-note-week-body]', { hasText: body })) &&
    (await vet.page.getByRole('button', { name: /^(Add|Edit): Note for/ }).count()) === 0);
  await vet.context.close();
}

async function horseCalendar(browser) {
  const { context, page } = await login(browser, 'trainer');
  await page.goto(`${BASE}/horses/${HORSE_01}`, { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'Month · year' }).click();
  await page.waitForURL(/\/calendar/);
  const count = Number((await page.locator('[data-testid=calendar-count]').innerText()).match(/\d+/)?.[0] ?? 0);
  check('horse calendar month lists agenda + care', count >= 5, `${count} items`);
  check('day list opens an item (read-only sheet)', await (async () => {
    const item = page.locator('[data-testid=calendar-day-list] button').first();
    if (!(await appears(item, 5000))) {
      await page.locator('button[aria-pressed]').filter({ hasText: /\d/ }).nth(new Date().getUTCDate() - 1).click();
    }
    await page.locator('[data-testid=calendar-day-list] button').first().click();
    return appears(page.getByRole('dialog'));
  })());
  await page.keyboard.press('Escape');
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: `${OUT}/horse-calendar.pdf` });
  await page.emulateMedia({ media: 'screen' });
  check('calendar PDF = report table (print)', readFileSync(`${OUT}/horse-calendar.pdf`).length > 1000);
  await page.getByRole('link', { name: 'Year' }).click();
  await page.waitForURL(/view=year/);
  check('year view renders 12 months', (await page.locator('a[href*="view=month&date="]').count()) >= 365);
  await page.screenshot({ path: `${OUT}/horse-calendar-year.png`, fullPage: true });
  await context.close();

  const owner = await login(browser, 'owner');
  await owner.page.goto(`${BASE}/horses/${HORSE_01}/calendar`, { waitUntil: 'networkidle' });
  const ownOk = await appears(owner.page.locator('[data-testid=calendar-count]'));
  // A horse route streams (loading.tsx), so not-found arrives as the not-found UI, not an HTTP 404.
  await owner.page.goto(`${BASE}/horses/${HORSE_05}/calendar`, { waitUntil: 'networkidle' });
  const otherHidden = (await owner.page.locator('[data-testid=calendar-count]').count()) === 0 &&
    (await owner.page.getByText('Demo Horse 05').count()) === 0;
  check('owner: own horse calendar, never another horse', ownOk && otherHidden);
  await owner.context.close();
}

async function archive(browser) {
  const { context, page } = await login(browser, 'trainer');
  await page.goto(`${BASE}/horses`, { waitUntil: 'networkidle' });
  const retired = page.getByRole('link', { name: /Zz Retired Horse/ });
  const rehabRow = page.locator('li', { hasText: 'Zz Rehab Horse' });
  check('archived horse hidden by default; rehab horse listed with badge',
    (await retired.count()) === 0 && (await appears(rehabRow.getByText('Inactive / rehab'))));
  await page.getByRole('switch', { name: /Show archived/ }).click();
  check('Show archived reveals it with its badge', await appears(page.locator('li', { hasText: 'Zz Retired Horse' }).getByText('Archived')));
  await page.goto(`${BASE}/planning`, { waitUntil: 'networkidle' });
  check('planning board offers neither archived nor inactive horses',
    (await page.locator('[data-testid=planning-board]', { hasText: 'Zz Retired Horse' }).count()) === 0 &&
    (await page.locator('[data-testid=planning-board]', { hasText: 'Zz Rehab Horse' }).count()) === 0);
  await context.close();
}

async function invites(browser) {
  const { context, page } = await login(browser, 'trainer');
  await page.goto(`${BASE}/horses`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Team', exact: true }).click();
  const email = `owner.invite.${Date.now()}@parity.local`;
  await page.fill('#invite-email', email);
  const roles = await page.locator('#invite-role option').allInnerTexts();
  check('invite offers all four roles', ['Trainer', 'Rider / groom', 'Owner', 'Vet'].every((r) => roles.includes(r)), roles.join(', '));
  await page.selectOption('#invite-role', 'owner');
  await page.selectOption('#invite-contact', { label: 'Demo Owner' });
  await page.getByRole('button', { name: 'Invite' }).click();
  const row = page.locator('li', { hasText: email });
  check('owner invite created, code shown', await appears(row.locator('code')));
  await row.getByRole('button', { name: 'Copy invitation' }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  const code = await row.locator('code').innerText();
  check('share text carries the code', copied.includes(code) && copied.includes(email));
  const { data } = await admin.from('invitations').select('role, contact_id').eq('id', code).single();
  check('stored as owner of the owner-contact', data?.role === 'owner' && data?.contact_id === '0a11ce00-0000-4000-8000-000000004000');
  await page.screenshot({ path: `${OUT}/invites.png` });
  await row.getByRole('button', { name: 'Revoke' }).click();
  await page.waitForFunction((e) => !document.body.innerText.includes(e), email, { timeout: 15000 }).catch(() => undefined);
  check('revoke removes it from pending', (await page.locator('li', { hasText: email }).count()) === 0);
  await context.close();
}

async function deviation(browser) {
  const { context, page } = await login(browser, 'staff');
  await page.goto(`${BASE}/sessions/${PLANNED_SESSION}`, { waitUntil: 'networkidle' });
  await page.selectOption('#plan_deviation', 'adjusted');
  await page.selectOption('#deviation_reason', 'ground');
  await page.fill('#deviation_note', 'E2E: arena closed');
  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Compared to plan' }) });
  await card.getByRole('button', { name: 'Save' }).click();
  await appears(card.getByText('Saved', { exact: true }));
  const { data } = await admin.from('sessions').select('plan_deviation, deviation_reason, deviation_note, replaced_by').eq('id', PLANNED_SESSION).single();
  check('staff records a plan deviation', data?.plan_deviation === 'adjusted' && data?.deviation_reason === 'ground' && data?.replaced_by === null, JSON.stringify(data));
  await context.close();
}

async function inbox(browser) {
  const staff = await login(browser, 'staff');
  await staff.page.goto(`${BASE}/sessions/import`, { waitUntil: 'networkidle' });
  check('staff does not get the inbox (trainer-only)', (await staff.page.getByText('Arrived from Polar').count()) === 0);
  await staff.context.close();

  const { context, page } = await login(browser, 'trainer');
  await page.goto(`${BASE}/sessions/import`, { waitUntil: 'networkidle' });
  const row = page.locator('li', { hasText: 'Polar archive (Coach)' });
  check('archive ride listed with source and watch', await appears(row.getByText(/Polar archive \(Coach\) · Polar Vantage V3/)));
  check('up to 3 suggestions with their reason', await appears(row.getByText(/Suggested: Demo Horse 02, Demo Horse 01 — Same day and region/)));
  const pre = await row.locator('select').evaluate((s) => s.options[s.selectedIndex].text);
  check('first suggestion preselected', pre === 'Demo Horse 02', pre);
  await row.getByRole('button', { name: 'Import' }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('Polar archive (Coach)'), null, { timeout: 30000 }).catch(() => undefined);
  const { data: s } = await admin.from('sessions').select('id, horse_id, source, external_id').eq('id', ARCHIVE_SESSION).maybeSingle();
  const { count } = await admin.from('measurements').select('id', { count: 'exact', head: true }).eq('session_id', ARCHIVE_SESSION);
  const { data: ib } = await admin.from('polar_inbox').select('status, session_id').eq('id', INBOX).single();
  check('assigning creates the session with the importer id + own source', s?.source === 'polar_coach' && s?.external_id === EXERCISE && s?.horse_id === '0a11ce00-0000-4000-8000-000000001001', JSON.stringify(s));
  check('measurements written via the shared parser', (count ?? 0) > 10, `${count} rows`);
  check('inbox row marked imported', ib?.status === 'imported' && ib?.session_id === ARCHIVE_SESSION);
  await page.screenshot({ path: `${OUT}/inbox.png` });
  await context.close();
}

async function main() {
  const browser = await chromium.launch();
  const only = process.argv[2];
  const steps = [
    ['routes', async () => { for (const r of ['trainer', 'staff', 'owner', 'vet']) await sweep(browser, r); }],
    ['notes', () => stableNotes(browser)],
    ['calendar', () => horseCalendar(browser)],
    ['archive', () => archive(browser)],
    ['invites', () => invites(browser)],
    ['deviation', () => deviation(browser)],
    ['inbox', () => inbox(browser)],
  ];
  try {
    for (const [name, fn] of steps) {
      if (only && only !== name) continue;
      try {
        await fn();
      } catch (err) {
        check(`${name}: no crash`, false, err instanceof Error ? err.message.split('\n')[0] : String(err));
      }
    }
  } finally {
    await browser.close();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed === 0 ? 0 : 1);
}

void main();
