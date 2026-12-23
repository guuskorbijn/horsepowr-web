// Fails when a mirrored module has drifted from its source in the mobile repo.
//
// The duplication is sanctioned — CLAUDE.md forbids importing the RN repo as a
// build dependency and Vercel builds this repo alone — but UNCHECKED
// duplication of a recurrence expander or a targets schema is how two products
// quietly start disagreeing about what a user's data means. This makes drift
// loud instead of silent.
//
// Skips when the mobile repo is not on disk, so CI and Vercel stay green. It is
// a developer guard, not a build gate.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, '..');
// HORSEPOWR_APP_DIR points at another checkout of the app (e.g. a worktree on main).
const app = resolve(process.env.HORSEPOWR_APP_DIR ?? resolve(web, '../horsepowr'));

import { MIRROR } from './mirror-list.mjs';

if (!existsSync(app)) {
  console.log('check:mirror - mobile repo not present, skipping.');
  process.exit(0);
}

/** Strip the provenance header and undo the import rewrites. */
function normalise(text) {
  return text
    .replace(/^\/\*\*[\s\S]*?\*\/\n\n/, '')
    .replaceAll('@/services/calendar/trainingTargets', '@/schemas/trainingTargets')
    .replaceAll('@/services/time/civilDate', '@/utils/civilDate')
    .replaceAll('@/services/time/timezone', '@/utils/timezone')
    .replaceAll('@/services/hrZone', '@/utils/hrZone')
    .replaceAll('@/services/calendar/plannedSnapshot', '@/schemas/plannedSnapshot')
    .replaceAll('@/services/calendar/createEventInput', '@/services/calendar/calendarService')
    .replaceAll("import { log } from '@/lib/log';", "import { getLogger } from '@/services/logger';")
    .replaceAll('log.', 'getLogger().')
    .trim();
}

/** The mobile commit a mirrored file says it was vendored from, or null. */
function pinnedCommit(text) {
  const match = /Vendored from the mobile repo, commit ([0-9a-f]{7,40})/.exec(text);
  return match ? match[1] : null;
}

let drifted = 0;
let unpinned = 0;
for (const [source, mirror] of MIRROR) {
  const a = readFileSync(resolve(app, source), 'utf8').trim();
  const raw = readFileSync(resolve(web, mirror), 'utf8');
  // Content is what decides drift; the pinned commit is provenance, so a
  // reader of the copy can find the exact source it was taken from.
  if (pinnedCommit(raw) === null) {
    unpinned += 1;
    console.error(`UNPINNED  ${mirror} has no "Vendored from the mobile repo, commit <hash>" line`);
  }
  const b = normalise(raw);
  if (a !== b) {
    drifted += 1;
    console.error(`DRIFT  ${mirror} differs from horsepowr/${source}`);
  }
}

if (unpinned > 0) {
  console.error(`\n${unpinned} mirrored file(s) do not name the commit they were vendored from.`);
  process.exit(1);
}
if (drifted > 0) {
  console.error(`\n${drifted} mirrored file(s) drifted. Re-mirror from the mobile repo.`);
  process.exit(1);
}
console.log(`check:mirror - ${MIRROR.length} files in sync.`);
