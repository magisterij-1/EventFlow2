import js from '@eslint/js'
import globals from 'globals'

export default [
  { ignores: ['playwright-report/', 'test-results/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      sourceType: 'module',
      globals: globals.node,
    },
  },
]
