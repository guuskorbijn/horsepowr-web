'use client';

import { useCallback, useEffect, useState } from 'react';
import { log } from '@/lib/log';

/**
 * useState that persists to localStorage (per-user view state). SSR-safe:
 * starts from `initial`, then hydrates from storage on mount.
 *
 * Storage is written only when the CALLER sets a value — never from an effect.
 * An effect that mirrors state to storage writes the initial value back in the
 * same commit it hydrates, and under React StrictMode's double effects that
 * wiped the stored value before it could be read again.
 */
export function usePersistentState<T>(
  key: string,
  initial: T,
): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(initial);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      // One-time hydration from storage; not a render-driven state cascade.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw !== null) setValue(JSON.parse(raw) as T);
    } catch (err: unknown) {
      // Unreadable/blocked storage: the in-memory default stands.
      log.warn('persistent state: could not read storage', { key, error: err instanceof Error ? err.message : String(err) });
    }
  }, [key]);

  const set = useCallback(
    (next: T) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch (err: unknown) {
        // Quota/blocked storage: state still works in memory this session.
        log.warn('persistent state: could not write storage', { key, error: err instanceof Error ? err.message : String(err) });
      }
    },
    [key],
  );

  return [value, set];
}
