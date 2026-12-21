// @ts-check
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { architecture } from './architecture.js';

/**
 * Configuración de ESLint del monorepo.
 *
 * @param {{ tsconfigRootDir: string }} options
 */
export function indicast({ tsconfigRootDir }) {
  return defineConfig(
    globalIgnores([
      '**/dist/**',
      '**/.turbo/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      '.agents/**',
      '.claude/skills/**',
      // Las carpetas de publicación en Vercel (scripts/deploy-vercel.ts) llevan builds.
      '.vercel-deploy/**',
    ]),
    js.configs.recommended,
    tseslint.configs.strictTypeChecked,
    tseslint.configs.stylisticTypeChecked,
    {
      name: 'indicast/typescript',
      languageOptions: {
        parserOptions: { projectService: true, tsconfigRootDir },
        globals: { ...globals.browser },
      },
      rules: {
        '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      },
    },
    {
      name: 'indicast/react',
      files: ['**/*.tsx'],
      ...reactHooks.configs.flat['recommended-latest'],
    },
    {
      name: 'indicast/node',
      files: ['scripts/**', 'e2e/**', '**/*.config.{js,ts}', 'packages/config/**', '.claude/hooks/**'],
      languageOptions: { globals: { ...globals.node } },
    },
    {
      name: 'indicast/javascript',
      files: ['**/*.{js,mjs,cjs}'],
      ...tseslint.configs.disableTypeChecked,
    },
    ...architecture,
  );
}
