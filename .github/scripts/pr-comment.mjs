// Objavi komentar k pull requestu. Če komentar z isto oznako že obstaja, ga posodobi.
// Uporaba: node pr-comment.mjs <oznaka> <datoteka.md>
// Okolje: GITHUB_TOKEN, GITHUB_REPOSITORY, PR_NUMBER
import { readFile } from 'node:fs/promises'

// GitHub sprejme največ 65536 znakov.
const MAX_LENGTH = 60_000

const [key, file] = process.argv.slice(2)
const { GITHUB_TOKEN, GITHUB_REPOSITORY, PR_NUMBER } = process.env
if (!key || !file || !GITHUB_TOKEN || !GITHUB_REPOSITORY || !/^\d+$/.test(PR_NUMBER ?? '')) {
  throw new Error('Manjka oznaka, datoteka, GITHUB_TOKEN, GITHUB_REPOSITORY ali PR_NUMBER.')
}

const api = `${process.env.GITHUB_API_URL || 'https://api.github.com'}/repos/${GITHUB_REPOSITORY}/issues`

async function call(path, method = 'GET', body) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: body && JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`${method} ${path}: GitHub je vrnil ${response.status}.`)
  return response.json()
}

async function findComment(marker) {
  for (let page = 1; ; page += 1) {
    const comments = await call(`/${PR_NUMBER}/comments?per_page=100&page=${page}`)
    // Oznako lahko v svoj komentar prilepi kdorkoli, zato posodabljamo samo komentarje bota.
    const found = comments.find((comment) => comment.user?.type === 'Bot' && comment.body?.startsWith(marker))
    if (found || comments.length < 100) return found
  }
}

const marker = `<!-- eventflow:${key} -->`
let text = await readFile(file, 'utf8')
if (text.length > MAX_LENGTH) text = `${text.slice(0, MAX_LENGTH)}\n\n… izpis je skrajšan.`

const body = `${marker}\n${text}`
const existing = await findComment(marker)
if (existing) await call(`/comments/${existing.id}`, 'PATCH', { body })
else await call(`/${PR_NUMBER}/comments`, 'POST', { body })
console.log(existing ? 'Komentar je posodobljen.' : 'Komentar je objavljen.')
