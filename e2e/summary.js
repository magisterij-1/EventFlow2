// Iz poročila Playwrighta pripravi povzetek v Markdownu za komentar k pull requestu.
// Uporaba: node summary.js > povzetek.md
import { readFile } from 'node:fs/promises'
import { stripVTControlCharacters } from 'node:util'

const MAX_ERROR_LENGTH = 1500

function collectSpecs(suite) {
  return [...(suite.specs ?? []), ...(suite.suites ?? []).flatMap(collectSpecs)]
}

function describeFailure(spec) {
  const messages = spec.tests
    .flatMap((test) => test.results)
    .flatMap((result) => result.errors ?? [])
    .map((error) => stripVTControlCharacters(error.message ?? ''))
  const text = messages.join('\n\n').slice(0, MAX_ERROR_LENGTH) || 'Brez opisa napake.'

  return `<details><summary>${spec.title}</summary>\n\n~~~text\n${text}\n~~~\n\n</details>`
}

async function readReport() {
  try {
    return JSON.parse(await readFile(new URL('test-results/results.json', import.meta.url), 'utf8'))
  } catch (error) {
    console.error('Poročila Playwrighta ni mogoče prebrati:', error.message)
    return null
  }
}

const report = await readReport()
const specs = report ? collectSpecs(report) : []
const failed = specs.filter((spec) => !spec.ok)
// Napake zunaj testov, npr. če se strežnik ne zažene.
const globalErrors = report?.errors ?? []
const lines = ['## E2E-testi', '']

if (specs.length === 0) {
  lines.push('❌ **Testi se niso izvedli.** Vzrok je v dnevniku zagona.')
} else if (failed.length === 0 && globalErrors.length === 0) {
  lines.push(`✅ **Vseh ${specs.length} testov je uspelo.**`)
} else {
  lines.push(`❌ **Uspelo je ${specs.length - failed.length} od ${specs.length} testov.**`)
}

if (specs.length > 0) {
  lines.push('', '| Test | Izid |', '| --- | --- |')
  for (const spec of specs) lines.push(`| ${spec.title} | ${spec.ok ? '✅' : '❌'} |`)
}

if (failed.length > 0) lines.push('', '### Napake', '', ...failed.map(describeFailure))

if (process.env.ARTIFACT_URL) {
  lines.push('', `🎥 [Videoposnetki in posnetki zaslona neuspelih testov](${process.env.ARTIFACT_URL})`)
}
if (process.env.RUN_URL) lines.push('', `[Dnevnik zagona](${process.env.RUN_URL})`)

console.log(lines.join('\n'))
