// Shared ESLint flat config for the TraceGH workspace.
// Strict type-aware TypeScript rules everywhere; Next.js/React/a11y rules for apps/web only.
import js from '@eslint/js';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * @param {{ rootDir: string, webDir: string }} options
 * @returns {import('typescript-eslint').ConfigArray}
 */
export function createConfig({ rootDir, webDir }) {
  const webFiles = [`${webDir}/**/*.{ts,tsx,js,jsx,mjs}`];

  return tseslint.config(
    {
      ignores: [
        '**/node_modules/**',
        '**/dist/**',
        '**/.next/**',
        '**/coverage/**',
        '**/next-env.d.ts',
        '**/src/generated/**',
        'docs/design/**',
      ],
    },
    js.configs.recommended,
    ...tseslint.configs.strictTypeChecked,
    ...tseslint.configs.stylisticTypeChecked,
    {
      languageOptions: {
        globals: { ...globals.node },
        parserOptions: {
          projectService: {
            allowDefaultProject: ['*.js', '*.mjs', 'packages/config/*.js', `${webDir}/*.mjs`],
          },
          tsconfigRootDir: rootDir,
        },
      },
      rules: {
        '@typescript-eslint/no-explicit-any': 'error',
        '@typescript-eslint/consistent-type-imports': 'error',
        '@typescript-eslint/explicit-module-boundary-types': 'error',
        '@typescript-eslint/no-floating-promises': 'error',
        'no-console': ['error', { allow: ['warn', 'error'] }],
      },
    },
    {
      // Nest relies on runtime class references for dependency injection; type-only
      // imports would erase them, so allow regular imports in the API.
      files: ['apps/api/**/*.ts'],
      rules: {
        '@typescript-eslint/consistent-type-imports': 'off',
        '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
        // Nest types option parameters as classes but documents plain object literals.
        '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
      },
    },
    ...nextCoreWebVitals.map((config) => ({
      ...config,
      files: webFiles,
      settings: { ...config.settings, next: { rootDir: webDir } },
    })),
    {
      files: webFiles,
      languageOptions: { globals: { ...globals.browser } },
    },
    {
      files: ['**/*.js', '**/*.mjs'],
      ...tseslint.configs.disableTypeChecked,
    },
    {
      // Plain JS config files are typed with JSDoc instead.
      files: ['**/*.js', '**/*.mjs'],
      rules: { '@typescript-eslint/explicit-module-boundary-types': 'off' },
    },
    {
      files: ['**/*.test.ts', '**/*.spec.ts', '**/test/**/*.ts'],
      rules: {
        '@typescript-eslint/no-unsafe-assignment': 'off',
        '@typescript-eslint/no-unsafe-member-access': 'off',
        // supertest exposes response bodies as `any`; assertions validate their shape.
        '@typescript-eslint/no-unsafe-argument': 'off',
      },
    },
    prettier,
  );
}
