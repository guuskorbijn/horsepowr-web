// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest';
import { StrictMode, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { usePersistentState } from './usePersistentState';

const strict = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;

/** Node 25's experimental global localStorage shadows jsdom's; use a plain in-memory one. */
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

describe('usePersistentState', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { value: memoryStorage(), configurable: true });
  });

  it('hydrates a stored value, also under StrictMode double effects', () => {
    window.localStorage.setItem('k', JSON.stringify({ personId: 'p1' }));
    const { result } = renderHook(() => usePersistentState('k', { personId: null as string | null }), { wrapper: strict });
    expect(result.current[0]).toEqual({ personId: 'p1' });
    expect(JSON.parse(window.localStorage.getItem('k')!)).toEqual({ personId: 'p1' });
  });

  it('writes on set', () => {
    const { result } = renderHook(() => usePersistentState('k', 1), { wrapper: strict });
    act(() => result.current[1](5));
    expect(result.current[0]).toBe(5);
    expect(window.localStorage.getItem('k')).toBe('5');
  });
});
