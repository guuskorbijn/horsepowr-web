// LOCAL-ONLY seed for the go-live run, ON TOP of e2e/seed-parity.mjs: a
// retired (archived) horse and a rehab (inactive) horse, a session started
// from a planned item, and one Polar ARCHIVE ride in the inbox whose gzipped
// TCX sits in the private bucket. Every name is synthetic. Refuses any
// non-local Supabase URL.
//
//   node e2e/seed-parity.mjs && node e2e/seed-golive.mjs
import { createClient } from '@supabase/supabase-js';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const status = JSON.parse(
  execSync('supabase status -o json', { cwd: process.env.MOBILE_REPO ?? '../horsepowr', stdio: ['ignore', 'pipe', 'ignore'] }).toString(),
);
const API = String(status.API_URL);
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API)) throw new Error('refusing: not a local Supabase');
const admin = createClient(API, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const ORG = '0a11ce00-0000-4000-8000-000000000001';
const id = (n) => `0a11ce00-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const GOLIVE = {
  retired: id(9001),
  rehab: id(9002),
  plannedSession: id(9101),
  inbox: id(9201),
  exerciseId: 'e2e-coach-0001',
};
const must = ({ error, data }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

async function main() {
  const horses = must(await admin.from('horses').select('id, name').eq('org_id', ORG).order('name').limit(2), 'horses');
  if (horses.length < 2) throw new Error('run e2e/seed-parity.mjs first');
  must(await admin.from('horses').upsert([
    { id: GOLIVE.retired, org_id: ORG, name: 'Zz Retired Horse', active: false, archived_at: new Date().toISOString(), max_hr: 220, source: 'polar' },
    { id: GOLIVE.rehab, org_id: ORG, name: 'Zz Rehab Horse', active: false, archived_at: null, max_hr: 220, source: 'app' },
  ]), 'archive horses');

  // A session started from horse 01's first planned item (plan deviation).
  const event = must(
    await admin.from('calendar_events').select('id, starts_at').eq('horse_id', horses[0].id).is('recurrence_rule', null).order('starts_at').limit(1),
    'planned event',
  )[0];
  must(await admin.from('sessions').upsert({
    id: GOLIVE.plannedSession, horse_id: horses[0].id, started_at: event.starts_at,
    ended_at: new Date(Date.parse(event.starts_at) + 45 * 60_000).toISOString(), synced: true, planned_event_id: event.id,
  }), 'planned session');

  // One archive ride: the raw TCX gzipped in polar-archive, referenced by the inbox row.
  const tcx = readFileSync(new URL('../src/services/import/__fixtures__/ride.tcx', import.meta.url));
  const rawPath = `${ORG}/polar_coach/${GOLIVE.exerciseId}.tcx.gz`;
  must(await admin.storage.from('polar-archive').upload(rawPath, gzipSync(tcx), { contentType: 'application/gzip', upsert: true }), 'raw file');
  await admin.from('sessions').delete().eq('external_id', GOLIVE.exerciseId);
  await admin.from('polar_inbox').delete().eq('id', GOLIVE.inbox);
  must(await admin.from('polar_inbox').insert({
    id: GOLIVE.inbox, org_id: ORG, user_id: null, polar_exercise_id: GOLIVE.exerciseId, started_at: '2025-06-14T08:00:00Z',
    duration_sec: 2700, sport: 'Riding', has_hr: true, tcx: null, source: 'polar_coach', watch: 'Polar Vantage V3',
    suggested_horse_ids: [horses[1].id, horses[0].id], suggestion_reason: 'Same day and region as the agenda (synthetic)',
    raw_path: rawPath, status: 'pending',
  }), 'inbox row');

  console.log(JSON.stringify({ ...GOLIVE, horse01: horses[0].id, suggested: horses[1].name }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
