#!/usr/bin/env node
// Enforces a gzipped client-JS budget for critical routes by measuring the
// chunks each route actually loads, read from the `.next/` build output.
//
// Next 16 removed the "First Load JS" column from `next build` output, so
// this no longer scrapes stdout. For an App Router route, the browser loads:
//   - `rootMainFiles` from `.next/build-manifest.json` (runtime + framework), and
//   - every chunk in the route's `entryJSFiles`, from
//     `.next/server/app/<page>_client-reference-manifest.js` (root layout,
//     nested layouts and the page itself).
// `polyfillFiles` are excluded: they're `<script noModule>`, which modern
// browsers skip. Lazily loaded chunks (`next/dynamic`, `import()`) aren't part
// of the initial load and aren't counted.
//
// Usage: `npm run build && npm run bundle:check` (or `node scripts/check-bundle-size.mjs [distDir]`).
// Prints a per-route table, appends it to the GitHub job summary when
// GITHUB_STEP_SUMMARY is set, and exits non-zero when a route is over budget
// or the build output can't be read.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';

/**
 * Gzipped initial client JS budget per route, in kB (1 kB = 1000 bytes, the
 * unit Next's old "First Load JS" column used). Keep the embed small: it
 * loads on other people's sites.
 */
export const BUDGETS = {
  '/embed/[id]': 150,
  '/welcome': 200,
};

const ANALYZE_HINT =
  'Investigate with `npx next analyze` (Turbopack Bundle Analyzer): ' +
  'https://nextjs.org/docs/app/api-reference/cli/next#next-analyze-options';

export class BundleCheckError extends Error {}

function readJson(file) {
  if (!existsSync(file)) throw new BundleCheckError(`missing ${file}; run \`npm run build\` first`);
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** The app-router page key (e.g. `/(app)/bets/page`) that serves `route` (e.g. `/bets`). */
function pageKeyFor(distDir, route) {
  const routes = readJson(join(distDir, 'app-path-routes-manifest.json'));
  const key = Object.keys(routes).find((k) => routes[k] === route && k.endsWith('/page'));
  if (!key) throw new BundleCheckError(`no app route ${route} in the build (is it still a page?)`);
  return key;
}

/** Evaluates the client reference manifest (a `globalThis.__RSC_MANIFEST[...] = {...}` script) in an isolated context. */
function clientReferenceManifest(distDir, pageKey) {
  const file = join(distDir, 'server', 'app', `${pageKey}_client-reference-manifest.js`);
  if (!existsSync(file)) throw new BundleCheckError(`missing ${file}; run \`npm run build\` first`);
  const sandbox = {};
  runInNewContext(readFileSync(file, 'utf8'), sandbox, { filename: file, timeout: 5000 });
  const manifest = sandbox.__RSC_MANIFEST?.[pageKey];
  if (!manifest?.entryJSFiles) throw new BundleCheckError(`${file} has no entryJSFiles for ${pageKey}`);
  return manifest;
}

/** The `.next/`-relative JS files the browser loads up front for `route`. */
export function routeJsFiles(distDir, route) {
  const build = readJson(join(distDir, 'build-manifest.json'));
  const { entryJSFiles } = clientReferenceManifest(distDir, pageKeyFor(distDir, route));
  const files = new Set(build.rootMainFiles ?? []);
  for (const chunks of Object.values(entryJSFiles)) for (const chunk of chunks) files.add(chunk);
  return [...files].filter((f) => f.endsWith('.js')).sort();
}

export function measureRoute(distDir, route) {
  let raw = 0;
  let gzip = 0;
  const files = routeJsFiles(distDir, route);
  for (const f of files) {
    const path = join(distDir, f);
    if (!existsSync(path)) throw new BundleCheckError(`${route} references ${f}, which isn't in ${distDir}`);
    const bytes = readFileSync(path);
    raw += bytes.length;
    gzip += gzipSync(bytes, { level: 9 }).length;
  }
  return { route, files: files.length, rawKb: raw / 1000, gzipKb: gzip / 1000 };
}

export function checkBudgets(distDir, budgets = BUDGETS) {
  return Object.entries(budgets).map(([route, budgetKb]) => {
    const m = measureRoute(distDir, route);
    return { ...m, budgetKb, over: m.gzipKb > budgetKb };
  });
}

export function formatTable(rows) {
  const lines = [
    '| Route | JS files | Raw | Gzipped | Budget (gzip) | Status |',
    '| --- | ---: | ---: | ---: | ---: | --- |',
  ];
  for (const r of rows) {
    lines.push(
      `| \`${r.route}\` | ${r.files} | ${r.rawKb.toFixed(1)} kB | ${r.gzipKb.toFixed(1)} kB | ${r.budgetKb} kB | ${r.over ? '❌ over' : '✅ ok'} |`,
    );
  }
  return lines.join('\n');
}

function main() {
  const distDir = resolve(process.argv[2] ?? '.next');
  let rows;
  try {
    rows = checkBudgets(distDir);
  } catch (err) {
    if (!(err instanceof BundleCheckError)) throw err;
    console.error(`bundle-size: ${err.message}`);
    process.exit(1);
  }

  const table = formatTable(rows);
  console.log(table);

  const failures = rows.filter((r) => r.over);
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    const note = failures.length > 0 ? `\n\n${ANALYZE_HINT}` : '';
    appendFileSync(summaryPath, `### Bundle size (initial client JS, gzipped)\n\n${table}${note}\n`);
  }

  if (failures.length > 0) {
    for (const f of failures) {
      console.error(
        `bundle-size: ${f.route} loads ${f.gzipKb.toFixed(1)} kB of gzipped JS, over its ${f.budgetKb} kB budget`,
      );
    }
    console.error(`bundle-size: ${ANALYZE_HINT}`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
