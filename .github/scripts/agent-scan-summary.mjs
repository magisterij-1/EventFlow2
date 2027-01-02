// Oceni poročilo Snyk Agent Scan in izpiše povzetek za komentar k pull requestu.
// Uporaba: node agent-scan-summary.mjs <poročilo.json> <izhodna koda skenerja> <mapa s skilli>
// Konča se s kodo 1, če pregled ni uspel ali če je našel resno tveganje.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

// Snyk ocenjuje tveganja s 100, 300, 600 in 1000. Opravilo pade pri visokem in kritičnem.
const FAIL_SCORE = 600

// Zadnja številka kode 30–39 pove vzrok neuspele analize.
// https://github.com/snyk/agent-scan/blob/main/docs/exit-codes.md
const SCAN_FAILURES = {
  2: 'Skener je dobil napačne argumente.',
  32: 'Snyk je zavrnil SNYK_TOKEN. Žeton je napačen ali je potekel.',
  33: 'SNYK_TOKEN nima potrebnih pravic.',
  36: 'Dosežena je omejitev števila pregledov. Opravilo znova zaženi pozneje.',
  100: 'Manjka GitHub Secret SNYK_TOKEN.',
}

function level(score) {
  if (score >= 1000) return 'kritično'
  if (score >= 600) return 'visoko'
  if (score >= 300) return 'srednje'
  return 'nizko'
}

function cell(text) {
  return String(text ?? '').replace(/\s+/g, ' ').replaceAll('|', '\\|').replaceAll('<', '&lt;').slice(0, 400)
}

function parse(text) {
  try {
    const paths = JSON.parse(text).scan_path_responses
    return Array.isArray(paths) ? paths : null
  } catch (error) {
    console.error('Poročila ni mogoče prebrati:', error.message)
    return null
  }
}

export function evaluate(reportText, exitCode, expectedSkills) {
  const problems = []
  if (exitCode !== 0) problems.push(SCAN_FAILURES[exitCode] ?? `Skener se je končal s kodo ${exitCode}.`)

  const paths = parse(reportText)
  if (!paths && exitCode === 0) problems.push('Skener ni vrnil veljavnega poročila.')

  const components = (paths ?? []).flatMap((item) => [
    { kind: 'Pot', name: item.path, error: item.error },
    ...(item.server_risks ?? []).map((server) => ({ kind: 'MCP', ...server })),
    ...(item.skill_risks ?? []).map((skill) => ({ kind: 'Skill', ...skill })),
  ])

  // Strežnikov MCP namenoma ne zaženemo, zato zavrnitev zagona ni napaka.
  if (exitCode === 0) {
    for (const { kind, name, error } of components) {
      if (error?.is_failure && error.category !== 'user_declined') {
        problems.push(`${kind} ${name}: ${error.message ?? error.category}`)
      }
    }
  }

  const scanned = new Set(components.filter(({ kind }) => kind === 'Skill').map(({ name }) => name))
  if (paths && exitCode === 0) {
    const missing = expectedSkills.filter((name) => !scanned.has(name))
    if (missing.length > 0) problems.push(`V poročilu manjkajo skilli: ${missing.join(', ')}.`)
  }

  const risks = components
    .flatMap(({ kind, name, risk_indexes: indexes }) =>
      Object.entries(indexes ?? {}).map(([risk, { score, evidence }]) => ({ kind, name, risk, score, evidence })))
    .sort((first, second) => second.score - first.score)

  const serious = risks.filter(({ score }) => !(score < FAIL_SCORE))
  return { problems, risks, serious, skills: [...scanned], failed: problems.length > 0 || serious.length > 0 }
}

export function toMarkdown({ problems, risks, serious, skills }) {
  const lines = ['## Varnostni pregled konfiguracije agenta', '']

  if (problems.length > 0) {
    lines.push('❌ **Pregled ni bil v celoti izveden, zato konfiguracija ni potrjena.**', '')
    lines.push(...problems.map((problem) => `- ${cell(problem)}`))
  } else if (serious.length > 0) {
    lines.push(`❌ **Najdenih je ${serious.length} visokih ali kritičnih tveganj.**`)
  } else if (risks.length > 0) {
    lines.push('✅ **Visokih in kritičnih tveganj ni.** Nižja tveganja so navedena za pregled.')
  } else {
    lines.push('✅ **Tveganj ni.**')
  }

  if (risks.length > 0) {
    lines.push('', '| Stopnja | Vrsta | Ime | Tveganje | Razlaga |', '| --- | --- | --- | --- | --- |')
    for (const { kind, name, risk, score, evidence } of risks) {
      lines.push(`| ${level(score)} (${score}) | ${kind} | ${cell(name)} | \`${risk}\` | ${cell(evidence)} |`)
    }
  }

  if (skills.length > 0) lines.push('', `Pregledani skilli: ${skills.map(cell).join(', ')}.`)
  lines.push('', 'Strežniki MCP iz `.mcp.json` se med pregledom ne zaženejo, zato opisi njihovih orodij niso pregledani.')
  if (process.env.RUN_URL) lines.push('', `Orodje: Snyk Agent Scan. [Dnevnik zagona](${process.env.RUN_URL})`)
  return lines.join('\n')
}

if (import.meta.main) {
  const [reportFile, exitCode, skillsDir] = process.argv.slice(2)
  const expected = readdirSync(skillsDir).filter((name) => existsSync(path.join(skillsDir, name, 'SKILL.md')))
  const result = evaluate(readFileSync(reportFile, 'utf8'), Number(exitCode), expected)
  console.log(toMarkdown(result))
  process.exitCode = result.failed ? 1 : 0
}
