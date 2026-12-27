/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
  },
  plugins: ['@typescript-eslint', 'react-hooks', '@next/next'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'prettier',
  ],
  rules: {
    // Strict TypeScript
    // Note: no-floating-promises removed from root config — it requires
    // per-workspace parserOptions.project. Each workspace (admin-web via
    // eslint-config-next, backend via its own eslint.config.mjs) handles
    // type-aware linting independently.
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    '@typescript-eslint/no-non-null-assertion': 'error',
    // explicit-function-return-type moved to warn — React components are
    // inference-only. Export-level functions in shared libs should still annotate
    // per the CodingStandards wiki page.
    '@typescript-eslint/explicit-function-return-type': 'warn',
    // General
    'no-console': ['warn', { allow: ['warn', 'error'] }],
    'no-debugger': 'error',
    'prefer-const': 'error',
    'no-var': 'error',
    // `x != null` is an intentional null-or-undefined check across the apps —
    // allow it (eqeqeq with the `null` exception is the standard TS policy).
    eqeqeq: ['error', 'always', { null: 'ignore' }],
  },
  overrides: [
    {
      // E2E test harnesses assert on API payload shapes — non-null assertions
      // and `any` are idiomatic there and do not ship to production.
      files: ['tests/**/*.ts', 'tests/**/*.tsx'],
      rules: {
        '@typescript-eslint/no-non-null-assertion': 'off',
        '@typescript-eslint/no-explicit-any': 'off',
      },
    },
  ],
  ignorePatterns: [
    'node_modules/',
    'dist/',
    'build/',
    'coverage/',
    '.turbo/',
    '.next/',
    '.expo/',
    // Vendored research/spec extracts (460+ md, 50+ ts reference files from
    // other projects) — never compiled, never shipped. Linting them produced
    // hundreds of noise errors that masked real ones in CI.
    'docs/',
    '**/next-env.d.ts',
    '**/*-env.d.ts',
    'verification/',
    '*.js',
    '*.cjs',
  ],
};
