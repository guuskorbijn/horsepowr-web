// LOCAL-ONLY seed for the parity smoke tests: one synthetic stable with three
// locations, 42 horses, six people, activity types, a full week of agenda
// items (incl. a weekly series), health records and four role accounts.
// Every name is synthetic. Refuses any non-local Supabase URL.
//
//   node e2e/seed-parity.mjs            (reads URL + keys from `supabase status` in $MOBILE_REPO, default ../horsepowr)
import { createClient } from '@supabase/supabase-js';
import { execSync } from 'node:child_process';

const status = JSON.parse(
  execSync('supabase status -o json', { cwd: process.env.MOBILE_REPO ?? '../horsepowr', stdio: ['ignore', 'pipe', 'ignore'] }).toString(),
);
if (!String(status.API_URL).startsWith('http://127.0.0.1')) throw new Error('refusing: supabase status is not local');
// The instance MOBILE_REPO points at (a worktree may run its own on other ports).
const API = String(status.API_URL);
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API)) throw new Error('refusing: not a local Supabase');
const admin = createClient(API, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

export const PASSWORD = 'Parity-local-only-1';
export const ORG = '0a11ce00-0000-4000-8000-000000000001';
const id = (n) => `0a11ce00-0000-4000-8000-${String(n).padStart(12, '0')}`;
const must = ({ error, data }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

// Monday of the current week (UTC is fine for seeding: items get explicit zones).
const now = new Date();
const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7)));
const dayIso = (offset, hourUtc) => new Date(monday.getTime() + offset * 86_400_000 + hourUtc * 3_600_000).toISOString();
const dayKey = (offset) => new Date(monday.getTime() + offset * 86_400_000).toISOString().slice(0, 10);

async function main() {
  // Clean slate for this org only (cascade removes its rows).
  await admin.from('organizations').delete().eq('id', ORG);
  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const u of users.users.filter((x) => x.email?.endsWith('@parity.local'))) await admin.auth.admin.deleteUser(u.id);

  must(await admin.from('organizations').insert({ id: ORG, name: 'Parity Demo Stables', location: 'Breda', country: 'NL' }), 'org');
  const LOC = { breda: id(11), china: id(12), mexico: id(13) };
  must(await admin.from('locations').insert([
    { id: LOC.breda, org_id: ORG, name: 'Breda', country: 'NL', timezone: 'Europe/Amsterdam' },
    { id: LOC.china, org_id: ORG, name: 'China', country: 'CN', timezone: 'Asia/Shanghai' },
    { id: LOC.mexico, org_id: ORG, name: 'Mexico', country: 'MX', timezone: 'America/Mexico_City' },
  ]), 'locations');

  const accounts = {};
  for (const role of ['trainer', 'staff', 'owner', 'vet']) {
    const email = `${role}@parity.local`;
    const created = must(await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true }), `user ${role}`);
    accounts[role] = created.user.id;
    must(await admin.from('profiles').upsert({ id: created.user.id, email, name: `Demo ${role}`, org_id: ORG, role }), `profile ${role}`);
  }

  const zoneOf = { [LOC.breda]: 'Europe/Amsterdam', [LOC.china]: 'Asia/Shanghai', [LOC.mexico]: 'America/Mexico_City' };
  const horses = Array.from({ length: 42 }, (_, i) => ({
    id: id(1000 + i),
    org_id: ORG,
    name: `Demo Horse ${String(i + 1).padStart(2, '0')}`,
    location_id: i < 30 ? LOC.breda : i < 36 ? LOC.china : LOC.mexico,
    active: true,
    max_hr: 220,
  }));
  must(await admin.from('horses').insert(horses), 'horses');

  const people = ['Rider Alpha', 'Rider Bravo', 'Rider Charlie', 'Groom Delta', 'Groom Echo', 'Rider Foxtrot'].map((name, i) => ({
    id: id(2000 + i),
    org_id: ORG,
    display_name: name,
    initials: name.split(' ')[1].slice(0, 2).toUpperCase(),
    role_hint: name.startsWith('Groom') ? 'groom' : 'rider',
    profile_id: i === 0 ? accounts.staff : null,
  }));
  must(await admin.from('people').insert(people), 'people');

  const types = [
    ['Flatwork', 'training', '#2563EB'], ['Jumping', 'training', '#7C3AED'], ['Walker', 'other', '#64748B'],
    ['Laser', 'health', '#059669'], ['Show', 'competition', '#DB2777'],
  ].map(([name, kind, colour], i) => ({ id: id(3000 + i), org_id: ORG, name, kind, colour, sort: i }));
  must(await admin.from('activity_types').insert(types), 'activity types');

  // A week of items: every horse, Mon–Sat, one item per day, statuses mixed.
  const events = [];
  horses.forEach((h, hi) => {
    for (let d = 0; d < 6; d += 1) {
      const type = types[(hi + d) % 4];
      const status = d < 2 ? (hi % 7 === 0 ? 'not_done' : 'done') : 'planned';
      events.push({
        id: crypto.randomUUID(),
        org_id: ORG,
        horse_id: h.id,
        type: type.kind === 'training' ? 'training' : 'other',
        title: type.name,
        starts_at: dayIso(d, 8 + (hi % 4)),
        ends_at: dayIso(d, 9 + (hi % 4)),
        all_day: false,
        timezone: zoneOf[h.location_id],
        location_id: h.location_id,
        status,
        not_done_reason: status === 'not_done' ? 'weather' : null,
        assignee_person_id: people[(hi + d) % people.length].id,
        activity_type_id: type.id,
        created_by: accounts.trainer,
      });
    }
  });
  // A weekly series on horse 1 (Sunday hack) and a stable-wide farrier day.
  events.push({
    id: crypto.randomUUID(), org_id: ORG, horse_id: horses[0].id, type: 'training', title: 'Sunday hack',
    starts_at: dayIso(6, 9), ends_at: dayIso(6, 10), all_day: false, timezone: 'Europe/Amsterdam', status: 'planned',
    recurrence_rule: 'FREQ=WEEKLY', assignee_person_id: people[1].id, created_by: accounts.trainer,
  });
  events.push({
    id: crypto.randomUUID(), org_id: ORG, horse_id: null, type: 'farrier', title: 'Farrier visit',
    starts_at: dayIso(3, 7), ends_at: null, all_day: true, timezone: 'Europe/Amsterdam', status: 'planned', created_by: accounts.trainer,
  });
  for (let i = 0; i < events.length; i += 200) must(await admin.from('calendar_events').insert(events.slice(i, i + 200)), 'events');

  // Owner: linked to horses 1 and 2 through an owner-contact.
  const ownerContact = id(4000);
  must(await admin.from('contacts').insert({ id: ownerContact, org_id: ORG, name: 'Demo Owner', role: 'owner', profile_id: accounts.owner }), 'owner contact');
  must(await admin.from('horse_contacts').insert([
    { horse_id: horses[0].id, contact_id: ownerContact },
    { horse_id: horses[1].id, contact_id: ownerContact },
  ]), 'owner links');

  must(await admin.from('horse_health_records').insert([
    { org_id: ORG, horse_id: horses[0].id, kind: 'vaccination_influenza', occurred_on: dayKey(-150), title: 'Influenza', valid_until: dayKey(30), created_by: accounts.trainer },
    { org_id: ORG, horse_id: horses[0].id, kind: 'medication', occurred_on: dayKey(-1), title: 'Anti-inflammatory', medication_product: 'Product A', dose: '10 ml', route: 'oral', performed_by_person_id: people[3].id, created_by: accounts.trainer },
    { org_id: ORG, horse_id: horses[0].id, kind: 'soundness_check', occurred_on: dayKey(0), title: 'Monday trot-up', soundness_status: 'sound', created_by: accounts.trainer },
  ]), 'health');

  console.log(JSON.stringify({ org: ORG, horses: horses.length, events: events.length, accounts: Object.keys(accounts), monday: dayKey(0) }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
