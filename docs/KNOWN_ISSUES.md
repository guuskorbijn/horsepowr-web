# Known issues

## Refresh after save on the horse page (fixed in the app, framework issue open)

**Symptom (before 2026-12-23):** on `/horses/[id]`, master data, owner links
and documents saved, but only showed after a reload.

**Root cause, measured on a production build (`next build && next start`,
Next 16.2.9 with its bundled React `19.3.0-canary-3f0b9e61-20260317`):**

- Not a server cache: every route is dynamic, there is no fetch cache, and the
  refetch that `router.refresh()` sends returns the saved values (checked with
  curl and in the browser: the full RSC stream arrives).
- Not stale client state or a missing `key`: the cards rendered straight from
  their props.
- `revalidatePath` does not apply: the writes are client-side Supabase calls
  under RLS, not Server Actions.
- What actually happens: React receives the refresh payload, but the refresh
  transition stays suspended on the `[id]` segment's loading boundary. It waits
  on a React Flight chunk whose status is already `fulfilled`, and the root is
  never pinged (`pendingLanes = suspendedLanes`, `pingedLanes = 0`). Later
  refreshes get entangled with it, so they never commit either.
- It happens on about 3 of every 4 refreshes on the horse page, even a bare
  `router.refresh()` with no save. It never happens under `next dev`, and
  `/planning` and the dossier commit reliably. Removing
  `horses/[id]/loading.tsx` only moves the hang to the parent
  `horses/loading.tsx`.

**Fix in the app:** `src/hooks/useSavedSnapshot.ts`. A card shows what its
save returned right away (the updated row, the new document, the new owner
list) and still calls `router.refresh()` for the rest of the page. When fresh
server props do commit, they win again. It is used by `HorseMasterDataCard`
(master data + owners) and `HorseDocumentsCard` (upload + remove).
`e2e/parity.e2e.mjs` checks that each saved value is visible with no reload
or hard navigation (the document marker survives).

**Still open:** other parts of the horse page (header, health list) can stay
stale until the next navigation when the refresh does not commit. The real
fix is upstream: try Next 16.3.x (it bundles a newer React) once the go-live
is behind us, and drop the hook if the refresh commits reliably there. That
needs a decision: it is a framework minor bump.
