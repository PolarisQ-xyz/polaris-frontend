import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Mirror tsconfig's `@/*` path alias so specs can import app modules.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    // Node 25+ has its own `localStorage` global (undefined without a file to
    // back it), which hides jsdom's.
    execArgv: ['--no-experimental-webstorage'],
    include: ['src/**/*.spec.{ts,tsx}'],
  },
});
