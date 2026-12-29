import js from '@eslint/js';
import globals from 'globals';

const rules = { 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }] };
const language = (names) => ({ ecmaVersion: 2022, sourceType: 'module', globals: names });

export default [
  { ignores: ['dist/', 'playwright-report/', 'test-results/'] },
  js.configs.recommended,
  // src/core knows nothing about the page: only what Node and browsers have in common.
  { files: ['src/core/**'], languageOptions: language({ ...globals['shared-node-browser'], localStorage: 'readonly' }), rules },
  { files: ['src/**'], ignores: ['src/core/**'], languageOptions: language(globals.browser), rules },
  { files: ['examples/**'], languageOptions: language(globals.browser), rules },
  // Functions given to page.evaluate() run in the browser.
  { files: ['tests/**', 'scripts/**', '*.js'], languageOptions: language({ ...globals.node, ...globals.browser }), rules },
];
