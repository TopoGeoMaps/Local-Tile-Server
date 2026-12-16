// eslint.config.js
import js from '@eslint/js';
import eslintPluginPrettier from 'eslint-plugin-prettier';
import tseslint from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import security from 'eslint-plugin-security';
import jsdoc from 'eslint-plugin-jsdoc';
import globals from 'globals';

export default [
  { ignores: ['public', 'dist'] },
  js.configs.recommended,
  jsdoc.configs['flat/recommended'],
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: 'module',
        lib: ['es2022'],
        ecmaFeatures: {
          jsx: true,
          tsx: true,
        },
      },
      globals: {
        ...globals.node, // Add Node.js globals
        ...globals.browser, // Add browser globals
        ...globals.es6, // Add ES6 globals
        ...globals.mocha, // Add Mocha globals (describe, it, before, after, etc.)
        supertest: 'readonly', // Mark supertest as a global read-only variable
        expect: 'readonly', // Mark expect as a global read-only variable if your assertion library isn't automatically detected
        app: 'readonly', // Mark app as a global read-only variable
        server: 'readonly', // Mark server as a global read-only variable
      },
    },
  },
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    plugins: {
      prettier: eslintPluginPrettier,
      '@typescript-eslint': tseslint,
      jsdoc: jsdoc,
      security: security,
    },
  },
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    rules: {
      ...tseslint.configs['recommended'].rules,
      ...tseslint.configs['eslint-recommended'].rules,
      'no-console': process.env.NODE_ENV === 'production' ? 'error' : 'off',
      'no-debugger': process.env.NODE_ENV === 'production' ? 'error' : 'off',
      // This project uses TypeScript in "pragmatic/loose" mode (see tsconfig.json: strict: false) -
      // `any` is used deliberately in many places to bridge untyped third-party libs.
      '@typescript-eslint/no-explicit-any': 'off',
      // TypeScript's own checker understands ambient/global types (e.g. the `NodeJS` namespace)
      // that core ESLint's no-undef doesn't know about.
      'no-undef': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: 'next|err|info|reject|^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'prettier/prettier': 'error',
      'jsdoc/require-description': 'warn',
      'security/detect-object-injection': 'warn',
    },
  },
];
