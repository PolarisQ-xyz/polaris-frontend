import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const PUBLIC_EMPTY_STATE_FILES = [
  'src/app/(app)/markets/page.tsx',
  'src/app/(app)/perpetuals/page.tsx',
  'src/app/(app)/page.tsx',
];

describe('public empty states (#332)', () => {
  it.each(PUBLIC_EMPTY_STATE_FILES)(
    '%s does not direct traders to /create or mention admins',
    (relPath) => {
      const source = readFileSync(resolve(process.cwd(), relPath), 'utf-8');
      expect(source).not.toMatch(/\/create\b/i);
      expect(source).not.toMatch(/\badmin\b/i);
      expect(source).not.toMatch(/create a new one/i);
    },
  );
});
