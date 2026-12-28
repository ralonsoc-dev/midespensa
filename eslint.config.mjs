// @ts-check
import angular from 'angular-eslint';
import { defineConfig } from 'eslint/config';
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

// Direcciones de importación descritas en docs/02-arquitectura.md (sección 3).
const noDeepFeature = {
  group: ['@features/*/*/**'],
  message: 'Importa otra funcionalidad solo desde su index.ts.',
};
const noEscape = {
  group: ['../../*'],
  message: 'Fuera de la funcionalidad usa los alias @core, @shared o @features.',
};
const noSupabase = {
  group: ['@supabase/*', '@core/supabase/*'],
  message: 'Solo la capa data puede acceder a Supabase.',
};
const noFeatures = {
  group: ['@features/*', '@features/**'],
  message: 'core y shared no pueden depender de funcionalidades.',
};
/** @param {{ group: string[]; message: string }[]} patterns */
const restrict = (...patterns) => ({
  '@typescript-eslint/no-restricted-imports': /** @type {const} */ (['error', { patterns }]),
});

export default defineConfig(
  {
    ignores: [
      'dist/',
      '.angular/',
      'coverage/',
      'playwright-report/',
      'test-results/',
      'supabase/templates/',
      'src/app/core/supabase/database.types.ts',
    ],
  },
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.strict,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'app', style: 'camelCase' },
      ],
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
    },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
  },
  { files: ['src/app/*.ts'], rules: restrict(noDeepFeature, noSupabase) },
  { files: ['src/app/{core,shared}/**/*.ts'], rules: restrict(noFeatures, noSupabase) },
  {
    files: ['src/app/core/supabase/**/*.ts', 'src/app/core/*/data/**/*.ts'],
    rules: restrict(noFeatures),
  },
  {
    files: ['src/app/features/**/*.ts'],
    rules: restrict(noDeepFeature, noEscape, noSupabase),
  },
  { files: ['src/app/features/*/data/**/*.ts'], rules: restrict(noDeepFeature, noEscape) },
  {
    files: ['src/app/features/*/ui/**/*.ts'],
    rules: restrict(noDeepFeature, noEscape, noSupabase, {
      group: ['../data/*', '../state/*', '../pages/*'],
      message: 'ui solo recibe entradas y emite salidas.',
    }),
  },
  {
    files: ['src/app/features/*/domain/**/*.ts'],
    rules: restrict(noDeepFeature, noEscape, noSupabase, {
      group: ['@angular/*', '../data/*', '../state/*', '../ui/*', '../pages/*'],
      message: 'domain es TypeScript puro.',
    }),
  },
);
