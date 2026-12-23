import { describe, expect, it } from 'vitest';
import { readableTextOn } from '@/lib/readableText';

describe('readableTextOn', () => {
  it('dark text on light fills, white on dark fills, white for theme vars', () => {
    expect(readableTextOn('#F5D76E')).toBe('#111827');
    expect(readableTextOn('#9BD3C9')).toBe('#111827');
    expect(readableTextOn('#1F3A93')).toBe('#ffffff');
    expect(readableTextOn('var(--primary)')).toBe('#ffffff');
  });
});
