import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { GUARD_RULES, GUARD_SHAPE } from './eslint.config.base.js';

export default tseslint.config(
  {
    ignores: [
      'cli/**',
      'scripts/**',
      '.agents/**',
      '.opencode/**',
      '.pi/extensions/agentic-dev.js',
      'eslint.config.base.js',
      'guard-eslint-plugin.js',
      'eslint.config.tooling.mjs',
      'qa/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: [
      'node_modules/',
      'dist/',
      'build/',
      '.next/',
      'test-results/',
      'playwright-report/',
      'allure-results/',
      'allure-report/',
      'reports/',
      'cli/legacy/',
    ],
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      'no-unused-vars': 'warn',
      '@typescript-eslint/no-unused-vars': 'warn',
      'no-console': 'off',
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      'no-console': 'off',
    },
  },
  GUARD_RULES,
  ...GUARD_SHAPE,
  {
    files: ['scripts/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  }
);
