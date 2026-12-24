import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BundleCheckError, checkBudgets, formatTable, routeJsFiles } from './check-bundle-size.mjs';

// A minimal `.next/` laid out the way a Next 16 Turbopack build writes it.
let dist;
function write(rel, content) {
  const file = join(dist, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}
const gz = (s) => gzipSync(Buffer.from(s), { level: 9 }).length / 1000;
const RUNTIME = 'r'.repeat(4000);
const EMBED = 'e'.repeat(2000);

beforeEach(() => {
  dist = mkdtempSync(join(tmpdir(), 'bundle-check-'));
  write(
    'build-manifest.json',
    JSON.stringify({
      polyfillFiles: ['static/chunks/polyfill.js'],
      rootMainFiles: ['static/chunks/runtime.js', 'static/chunks/runtime.css'],
    }),
  );
  write('app-path-routes-manifest.json', JSON.stringify({ '/embed/[id]/page': '/embed/[id]' }));
  write(
    'server/app/embed/[id]/page_client-reference-manifest.js',
    'globalThis.__RSC_MANIFEST = globalThis.__RSC_MANIFEST || {};\n' +
      `globalThis.__RSC_MANIFEST["/embed/[id]/page"] = ${JSON.stringify({
        entryJSFiles: {
          '[project]/src/app/layout': ['static/chunks/layout.js'],
          '[project]/src/app/embed/[id]/page': ['static/chunks/layout.js', 'static/chunks/embed.js'],
        },
      })};`,
  );
  write('static/chunks/runtime.js', RUNTIME);
  write('static/chunks/layout.js', 'l');
  write('static/chunks/embed.js', EMBED);
  write('static/chunks/polyfill.js', 'p'.repeat(100_000));
});
afterEach(() => rmSync(dist, { recursive: true, force: true }));

describe('check-bundle-size', () => {
  it('collects root main files plus every entry chunk, deduped, without polyfills or CSS', () => {
    expect(routeJsFiles(dist, '/embed/[id]')).toEqual([
      'static/chunks/embed.js',
      'static/chunks/layout.js',
      'static/chunks/runtime.js',
    ]);
  });

  it('sums the gzipped size of each file and compares it to the budget', () => {
    const expected = gz(RUNTIME) + gz('l') + gz(EMBED);
    const [ok] = checkBudgets(dist, { '/embed/[id]': 150 });
    expect(ok.gzipKb).toBeCloseTo(expected, 6);
    expect(ok.over).toBe(false);

    const [over] = checkBudgets(dist, { '/embed/[id]': expected / 2 });
    expect(over.over).toBe(true);
    expect(formatTable([over])).toMatch(/`\/embed\/\[id\]` \| 3 \|.*❌ over/);
  });

  it('fails loudly instead of passing when the route or build output is missing', () => {
    expect(() => checkBudgets(dist, { '/welcome': 200 })).toThrow(BundleCheckError);
    rmSync(join(dist, 'build-manifest.json'));
    expect(() => checkBudgets(dist, { '/embed/[id]': 150 })).toThrow(/run `npm run build` first/);
  });
});
