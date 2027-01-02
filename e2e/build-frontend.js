// Zgradi frontend za E2E-teste z naslovom API-ja /api.
// Spremenljivko nastavi skripta, ker jo Git Bash v ukazu pretvori v pot na disku.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const { status, error } = spawnSync('npm run build', {
  cwd: fileURLToPath(new URL('../frontend/', import.meta.url)),
  env: { ...process.env, VITE_API_URL: '/api' },
  shell: true,
  stdio: 'inherit',
})

if (error) throw error
process.exitCode = status ?? 1
