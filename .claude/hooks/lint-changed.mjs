// Hook, ki ga Claude Code samodejno požene vsakič, ko agent uredi ali ustvari datoteko.
// Vklopljen je v .claude/settings.json (PostToolUse, orodji Edit in Write).
//
// Kaj naredi: z ESLintom preveri samo spremenjeno datoteko in popravi, kar zna.
// Napake, ki jih ESLint ne zna popraviti sam, sporoči agentu, da jih popravi on.
//
// S katero kodo se skripta konča:
//   0 = vse je v redu ali pa datoteke ni treba preverjati
//   2 = napaka; Claude Code izpisano besedilo pokaže agentu

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Korenska mapa projekta je dve ravni nad to skripto (.claude/hooks/).
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

// 1. Preberi, katera datoteka se je spremenila.
// Claude Code podatke pošlje na standardni vhod kot JSON:
// { "tool_input": { "file_path": "..." } }
let input = ''
for await (const chunk of process.stdin) input += chunk
const filePath = JSON.parse(input).tool_input?.file_path

// 2. Preskoči datoteke, ki niso JavaScript (npr. .md in .css).
if (!filePath || !/\.(js|jsx|cjs|mjs)$/.test(filePath)) process.exit(0)

// 3. Ugotovi, ali je datoteka v mapi backend, frontend ali mcp-server.
// Vsaka ima svoj ESLint in svoja pravila, drugih map ne preverjamo.
const file = path.resolve(root, filePath)
const [packageName] = path.relative(root, file).split(path.sep)
if (!['backend', 'frontend', 'mcp-server'].includes(packageName) || !existsSync(file)) process.exit(0)

// 4. Poišči ESLint tega paketa. Če manjka, agentu povej, kako ga namesti.
const cwd = path.join(root, packageName)
const eslint = path.join(cwd, 'node_modules', 'eslint', 'bin', 'eslint.js')
if (!existsSync(eslint)) {
  console.error(`ESLint ni nameščen. V mapi ${packageName}/ poženi npm ci.`)
  process.exit(2)
}

// 5. Poženi ESLint na tej datoteki. Možnost --fix samodejno popravi, kar je mogoče.
const result = spawnSync(process.execPath, [eslint, '--fix', file], { cwd, encoding: 'utf8' })

// 6. Če so napake ostale, jih izpiši in končaj s kodo 2, da jih agent vidi.
if (result.status !== 0) {
  console.error(result.stdout || result.stderr || result.error?.message)
  process.exit(2)
}
