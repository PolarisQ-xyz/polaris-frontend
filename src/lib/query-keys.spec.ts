import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { QueryClient } from '@tanstack/react-query';
import { invalidateAfterTrade, qk } from './query-keys';

const SRC = join(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe('qk factories', () => {
  it('ticker is keyed by feed id', () => {
    expect(qk.ticker(7)).toEqual(['ticker', 7]);
    expect(qk.ticker(undefined)).toEqual(['ticker', undefined]);
  });

  it('admin.all is a prefix of every admin key', () => {
    const prefix = qk.admin.all();
    expect(prefix).toEqual(['admin']);
    for (const make of Object.values(qk.admin) as ((key: string) => readonly unknown[])[]) {
      expect(make('k').slice(0, prefix.length)).toEqual(prefix);
    }
  });
});

describe('raw query keys guard (#288)', () => {
  it('no raw array query key exists outside query-keys.ts', () => {
    const offenders = sourceFiles(SRC)
      .filter((file) => !file.endsWith(join('lib', 'query-keys.ts')))
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .split('\n')
          .flatMap((line, i) =>
            /\bqueryKey\s*:\s*\[/.test(line) ? [`${relative(SRC, file)}:${i + 1}`] : [],
          ),
      );
    expect(offenders, 'use a qk.* factory from @/lib/query-keys').toEqual([]);
  });
});

function keysInvalidated(args: Parameters<typeof invalidateAfterTrade>[1]) {
  const invalidateQueries = vi.fn().mockResolvedValue(undefined);
  return invalidateAfterTrade({ invalidateQueries } as unknown as QueryClient, args).then(() =>
    invalidateQueries.mock.calls.map(([{ queryKey }]) => queryKey),
  );
}

describe('invalidateAfterTrade', () => {
  it('refreshes position, balance and portfolio row after a market buy', async () => {
    expect(await keysInvalidated({ kind: 'market', id: 'C1', address: 'GUSER' })).toEqual([
      ['state', 'C1'],
      ['price', 'C1'],
      ['position', 'C1', 'GUSER'],
      ['walletBalance', 'GUSER'],
      ['portfolio-row', 'C1', 'GUSER'],
    ]);
  });

  it('refreshes the perpetual equivalents after a perpetual buy', async () => {
    expect(await keysInvalidated({ kind: 'perpetual', id: 'P1', address: 'GUSER' })).toEqual([
      ['perpetualState', 'P1'],
      ['perpetualPrice', 'P1'],
      ['perpetualPosition', 'P1', 'GUSER'],
      ['walletBalance', 'GUSER'],
      ['portfolio-perpetual-row', 'P1', 'GUSER'],
    ]);
  });
});
