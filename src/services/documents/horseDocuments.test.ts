import { describe, expect, it, vi } from 'vitest';
import {
  addHorseDocument,
  documentPath,
  documentProblem,
  documentTitle,
  formatBytes,
  safeFileName,
} from './horseDocuments';
import type { Supa } from '@/lib/supabase/types';
import type { HorseDocumentRow } from '@/types/db';

const supa = {} as Supa;

describe('document rules', () => {
  it('makes a safe storage file name', () => {
    expect(safeFileName('../../etc/Pass port (scan).PDF')).toBe('Pass-port-scan-.PDF');
    expect(safeFileName('///')).toBe('document');
  });

  it('builds the policy path', () => {
    expect(documentPath('o', 'h', 'd', 'a b.pdf')).toBe('o/h/d/a-b.pdf');
  });

  it('titles from the file name when none typed', () => {
    expect(documentTitle('  ', 'passport.pdf')).toBe('passport');
    expect(documentTitle('FEI passport', 'x.pdf')).toBe('FEI passport');
  });

  it('accepts PDF, images, Office and text; refuses others, empty and > 25 MB', () => {
    expect(documentProblem({ name: 'a.pdf', type: 'application/pdf', size: 10 })).toBeNull();
    expect(documentProblem({ name: 'a.docx', type: '', size: 10 })).toBeNull();
    expect(documentProblem({ name: 'a.xlsx', type: '', size: 10 })).toBeNull();
    expect(documentProblem({ name: 'a.txt', type: 'text/plain', size: 10 })).toBeNull();
    expect(documentProblem({ name: 'a.jpg', type: 'image/jpeg', size: 10 })).toBeNull();
    expect(documentProblem({ name: 'a.exe', type: 'application/x-msdownload', size: 10 })).toBe('type');
    expect(documentProblem({ name: 'a.pdf', type: 'application/pdf', size: 0 })).toBe('empty');
    expect(documentProblem({ name: 'a.pdf', type: 'application/pdf', size: 25 * 1024 * 1024 + 1 })).toBe('size');
  });

  it('formats sizes', () => {
    expect(formatBytes(1536 * 1024)).toBe('1.5 MB');
    expect(formatBytes(100)).toBe('1 KB');
  });
});

describe('addHorseDocument', () => {
  const file = new File(['%PDF-1.4'], 'Scan 1.pdf', { type: 'application/pdf' });
  const ctx = { orgId: 'o', horseId: 'h', userId: 'u' };

  it('uploads first, then writes the row', async () => {
    const calls: string[] = [];
    const upload = vi.fn(async (_s: Supa, path: string) => {
      calls.push(`upload:${path}`);
    });
    const insert = vi.fn(async (_s: Supa, row: { storagePath: string; title: string; sizeBytes: number }) => {
      calls.push('insert');
      return { id: 'd', ...row } as unknown as HorseDocumentRow;
    });
    await addHorseDocument(supa, ctx, file, null, { generateId: () => 'd', upload, insert });
    expect(calls).toEqual(['upload:o/h/d/Scan-1.pdf', 'insert']);
    expect(insert.mock.calls[0]?.[1]).toMatchObject({ title: 'Scan 1', mimeType: 'application/pdf', sizeBytes: 8 });
  });

  it('refuses a bad file before uploading', async () => {
    const upload = vi.fn();
    await expect(
      addHorseDocument(supa, ctx, new File(['x'], 'a.exe', { type: 'application/x-msdownload' }), null, { upload }),
    ).rejects.toThrow('document: type');
    expect(upload).not.toHaveBeenCalled();
  });

  it('rethrows when the row fails after the upload', async () => {
    const insert = vi.fn(async () => {
      throw new Error('rls');
    });
    await expect(addHorseDocument(supa, ctx, file, 't', { generateId: () => 'd', upload: vi.fn(async () => undefined), insert })).rejects.toThrow('rls');
  });
});
