import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTypescript,
  prettier,
  {
    // #288: every react-query key goes through the `qk` factory so a query
    // and its invalidation can't drift apart. Only the factory itself may
    // spell out key arrays.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/query-keys.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Property[key.name="queryKey"] > ArrayExpression.value',
          message: 'Use a `qk.*` factory from @/lib/query-keys instead of a raw query-key array.',
        },
      ],
    },
  },
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
  ]),
]);

export default eslintConfig;
