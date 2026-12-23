'use client';

import { useCallback, useState } from 'react';

interface Snapshot<T> {
  /** The server prop this snapshot belongs to. */
  server: T;
  /** What the last save wrote, or null while the server prop is current. */
  saved: { value: T } | null;
}

/**
 * Server data a card can update itself after a save.
 *
 * Why: on /horses/[id] the production router does not reliably commit
 * `router.refresh()` (Next 16.2.9 with its bundled React canary). The refetch
 * returns the saved row, but the transition stays suspended on the [id]
 * loading boundary: it waits on a React Flight chunk that is already fulfilled
 * and never wakes it, so the card keeps the old props until a reload. See
 * docs/KNOWN_ISSUES.md (refresh-after-save).
 *
 * So a card shows what its save returned right away, and still calls
 * `router.refresh()` for the rest of the page. When fresh server props do
 * arrive (a new prop identity), they win again.
 */
export function useSavedSnapshot<T>(server: T): [T, (saved: T) => void] {
  const [snapshot, setSnapshot] = useState<Snapshot<T>>({ server, saved: null });
  let current = snapshot;
  if (snapshot.server !== server) {
    // New server props committed: drop the local copy (React's "adjust state
    // when a prop changes" pattern: a render-time update, no effect).
    current = { server, saved: null };
    setSnapshot(current);
  }
  const show = useCallback((saved: T) => setSnapshot((s) => ({ server: s.server, saved: { value: saved } })), []);
  return [current.saved !== null ? current.saved.value : server, show];
}
