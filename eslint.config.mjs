import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import hooks from 'eslint-plugin-react-hooks';
import a11y from 'eslint-plugin-jsx-a11y';

export default [
  { ignores: ['**/dist/**', '**/playwright-report/**', '**/test-results/**'] },
  js.configs.recommended,
  { rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] } },
  { files: ['**/*.js', '**/*.cjs'], languageOptions: { sourceType: 'commonjs', globals: globals.node } },
  {
    files: ['client/{src,tests}/**/*.{js,jsx}', 'client/vite.config.js'],
    ...react.configs.flat.recommended,
    plugins: { react, 'react-hooks': hooks, 'jsx-a11y': a11y },
    languageOptions: {
      sourceType: 'module', globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...react.configs.flat['jsx-runtime'].rules,
      ...a11y.flatConfigs.recommended.rules,
      'react/prop-types': 'off',
      'react/no-unescaped-entities': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // Scrollable tables take focus on purpose, so keyboard users can scroll them (WCAG 2.1.1).
      'jsx-a11y/no-noninteractive-tabindex': ['error', { tags: [], roles: ['region'], allowExpressionValues: true }],
    },
  },
  { files: ['**/tests/**'], languageOptions: { globals: { ...globals.node, ...globals.jest } } },
  { files: ['e2e/tests/**'], languageOptions: { globals: globals.browser } }, // page.evaluate() callbacks
];
