import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { createApi } from './api.js'
import { createServer } from './server.js'

// Že nastavljene okoljske spremenljivke imajo prednost pred datoteko .env.
const envFile = fileURLToPath(new URL('.env', import.meta.url))
if (existsSync(envFile)) process.loadEnvFile(envFile)

const api = createApi({
  baseUrl: process.env.EVENTFLOW_API_URL || 'http://localhost:3000/api',
  email: process.env.EVENTFLOW_EMAIL,
  password: process.env.EVENTFLOW_PASSWORD,
})

serveStdio(() => createServer(api))

// Standardni izhod je namenjen protokolu MCP, zato dnevnik pišemo na stderr.
console.error('Strežnik MCP za EventFlow je pripravljen.')
