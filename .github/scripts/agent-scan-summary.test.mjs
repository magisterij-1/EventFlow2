import assert from 'node:assert/strict'
import { test } from 'node:test'
import { evaluate, toMarkdown } from './agent-scan-summary.mjs'

function report({ skills = [{ name: 'primer', risk_indexes: {} }], servers = [], error } = {}) {
  return JSON.stringify({ scan_path_responses: [{ path: '.claude', skill_risks: skills, server_risks: servers, error }] })
}

test('a clean report passes', () => {
  const result = evaluate(report(), 0, ['primer'])
  assert.equal(result.failed, false)
  assert.match(toMarkdown(result), /Tveganj ni/)
})

test('a high risk fails and is listed', () => {
  const risk = { malicious_code: { score: 600, evidence: 'Pošlje podatke | drugam' } }
  const result = evaluate(report({ skills: [{ name: 'primer', risk_indexes: risk }] }), 0, ['primer'])
  assert.equal(result.failed, true)
  assert.match(toMarkdown(result), /visoko \(600\) \| Skill \| primer \| `malicious_code` \| Pošlje podatke \\\| drugam/)
})

test('a medium risk is listed but does not fail', () => {
  const risk = { private_data: { score: 300, evidence: 'Bere podatke' } }
  const result = evaluate(report({ servers: [{ name: 'eventflow', risk_indexes: risk }] }), 0, ['primer'])
  assert.equal(result.failed, false)
  assert.match(toMarkdown(result), /srednje \(300\)/)
})

test('a risk without a score fails', () => {
  const result = evaluate(report({ skills: [{ name: 'primer', risk_indexes: { malicious_code: {} } }] }), 0, ['primer'])
  assert.equal(result.failed, true)
})

test('a server that was not started is not a failure', () => {
  const servers = [{ name: 'eventflow', risk_indexes: {}, error: { is_failure: true, category: 'user_declined' } }]
  assert.equal(evaluate(report({ servers }), 0, ['primer']).failed, false)
})

test('a skill that could not be scanned fails', () => {
  const skills = [{ name: 'primer', risk_indexes: {}, error: { is_failure: true, category: 'skill_scan_error', message: 'Napaka' } }]
  assert.equal(evaluate(report({ skills }), 0, ['primer']).failed, true)
})

test('a skill missing from the report fails', () => {
  const result = evaluate(report(), 0, ['primer', 'drugi'])
  assert.deepEqual(result.problems, ['V poročilu manjkajo skilli: drugi.'])
})

test('a scan that did not run fails and explains why', () => {
  const error = { is_failure: true, category: 'analysis_error', message: 'Limit' }
  assert.match(toMarkdown(evaluate(report({ skills: [], error }), 36, ['primer'])), /omejitev števila pregledov/)
  assert.match(toMarkdown(evaluate('', 100, ['primer'])), /Manjka GitHub Secret SNYK_TOKEN/)
  assert.equal(evaluate('', 0, ['primer']).failed, true)
  assert.equal(evaluate('{}', 0, []).failed, true)
})
