// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { StrictMode, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { useSavedSnapshot } from './useSavedSnapshot';

const strict = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;

describe('useSavedSnapshot', () => {
  it('shows the server value until something is saved', () => {
    const server = { fei: 'NED1' };
    const { result } = renderHook(() => useSavedSnapshot(server), { wrapper: strict });
    expect(result.current[0]).toBe(server);
  });

  it('shows the saved value without new server props (no reload)', () => {
    const server = { fei: 'NED1' };
    const { result, rerender } = renderHook(({ s }) => useSavedSnapshot(s), { initialProps: { s: server }, wrapper: strict });
    act(() => result.current[1]({ fei: 'NED2' }));
    expect(result.current[0]).toEqual({ fei: 'NED2' });
    // A re-render with the SAME server props (refresh not committed) keeps it.
    rerender({ s: server });
    expect(result.current[0]).toEqual({ fei: 'NED2' });
  });

  it('lets fresh server props win again', () => {
    const { result, rerender } = renderHook(({ s }) => useSavedSnapshot(s), { initialProps: { s: ['a'] }, wrapper: strict });
    act(() => result.current[1](['a', 'b']));
    const fresh = ['a', 'b', 'c'];
    rerender({ s: fresh });
    expect(result.current[0]).toBe(fresh);
  });
});
