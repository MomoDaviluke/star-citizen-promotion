import tseslint from 'typescript-eslint'
import vueParser from 'vue-eslint-parser'
import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'

const isProduction = process.env.NODE_ENV === 'production'

export default [
  {
    name: 'app/files-to-ignore',
    ignores: [
      '**/dist/**',
      '**/dist-ssr/**',
      '**/coverage/**',
      '**/node_modules/**',
      '.agents/**',
      '.claude/**',
      '.codebuddy/**',
      '.workbuddy/**',
      '.trae/**',
      '.worktrees/**',
      '.vs/**',
      '.vscode/**',
      'screenshots/**',
      'test-results/**',
      'playwright-report/**',
      'server/**'
    ]
  },
  js.configs.recommended,
  ...pluginVue.configs['flat/essential'],
  {
    name: 'app/rules',
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/no-unused-vars': 'warn',
      'no-unused-vars': 'warn',
      'no-console': isProduction ? 'error' : 'warn',
      'no-debugger': isProduction ? 'error' : 'warn'
    }
  },
  {
    name: 'app/cli',
    files: ['scripts/**', 'load-tests/**', 'e2e/**', 'playwright.config.js'],
    rules: { 'no-console': 'off' }
  },
  {
    name: 'app/logger-allowed',
    files: ['src/utils/logger.js'],
    rules: {
      'no-console': 'off'
    }
  },
  {
    name: 'app/parser-options',
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2021
      },
      parserOptions: {
        parser: {
          ts: tseslint.parser,
          js: 'espree'
        }
      }
    }
  },
  {
    files: ['**/*.vue'],
    languageOptions: { parser: vueParser }
  },
  {
    files: ['**/*.ts', '**/*.vue'],
    rules: {
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': 'error',
      '@typescript-eslint/no-explicit-any': 'error'
    },
    plugins: { '@typescript-eslint': tseslint.plugin }
  },
  {
    files: ['**/*.ts'],
    languageOptions: { parser: tseslint.parser },
    rules: { 'no-undef': 'off' } // TypeScript resolves type-only names and ambient declarations.
  }
]
