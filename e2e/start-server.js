// Zažene aplikacijo za E2E-teste: backend streže tudi zgrajeni frontend, enako kot v produkciji.
// Zažene ga Playwright (webServer v playwright.config.js).
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const backendDir = new URL('../backend/', import.meta.url)
const frontendDist = fileURLToPath(new URL('../frontend/dist/', import.meta.url))
const port = process.env.E2E_PORT || '3100'

if (!existsSync(frontendDist)) {
  throw new Error('Manjka frontend/dist. V mapi e2e/ poženi npm run build:app.')
}

// Vrednosti nastavimo pred nalaganjem backenda. dotenv obstoječih spremenljivk ne prepiše,
// zato testi nikoli ne uporabijo baze iz backend/.env.
process.env.DATABASE_URL =
  process.env.E2E_DATABASE_URL || 'postgresql://e2e:e2e@127.0.0.1:55432/eventflow_e2e'
process.env.JWT_SECRET = randomBytes(32).toString('hex')
process.env.FRONTEND_DIST_DIR = frontendDist

const requireFromBackend = createRequire(new URL('server.js', backendDir))
const pool = requireFromBackend('./db')
const app = requireFromBackend('./server')

await pool.query(await readFile(new URL('database/schema.sql', backendDir), 'utf8'))

app.listen(Number(port), '127.0.0.1', () => {
  console.log(`EventFlow za E2E-teste deluje na vratih ${port}`)
})
