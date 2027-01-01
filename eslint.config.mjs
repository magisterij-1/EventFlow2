// Pravila za skripte zunaj paketov (deploy/, .github/, .claude/hooks/).
// Paketi imajo svoje datoteke eslint.config.js. MegaLinter ESLint vklopi samo, če je konfiguracija tudi v korenu.
import { createRequire } from 'node:module'

// V korenu ni package.json, zato uporabimo ESLint pravila, nameščena v backendu.
const require = createRequire(new URL('./backend/package.json', import.meta.url))
const js = require('@eslint/js')
const globals = require('globals')

export default [
  { ignores: ['backend/', 'frontend/', 'mcp-server/', 'e2e/', '.semgrep/', '.claude/skills/', 'megalinter-reports/'] },
  js.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      complexity: ['error', 25],
      'no-empty': ['error', { allowEmptyCatch: false }],
    },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
  },
]
