import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer as createHttpServer } from 'node:http'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { createApi } from '../api.js'
import { createServer } from '../server.js'

const BASE_URL = 'http://localhost:3000/api'
const event = {
  id: 42,
  title: 'Jazz večer',
  location: 'Maribor',
  max_participants: 10,
  category_id: 1,
  status: 'DRAFT',
  organization_account_id: 'org-1',
}
const newEvent = {
  naslov: 'Jazz večer',
  lokacija: 'Maribor',
  zacetek: '2099-03-01T18:00:00+01:00',
  konec: '2099-03-01T21:00:00+01:00',
  rok_za_prijavo: '2099-02-20T12:00:00+01:00',
  najvec_udelezencev: 10,
  kategorija_id: 1,
}

// Nadomesti backend. Ključ je "METODA /pot", vrednost [status, telo] ali funkcija.
async function connect(context, routes = {}, options = {}) {
  const calls = []
  const allRoutes = { 'POST /auth/login': [200, { token: 'token-1' }], ...routes }
  const fetch = async (url, init) => {
    const path = url.replace(BASE_URL, '')
    calls.push({
      route: `${init.method} ${path}`,
      authorization: init.headers.Authorization,
      body: init.body && JSON.parse(init.body),
    })
    const route = allRoutes[`${init.method} ${path}`]
    assert.ok(route, `Nepričakovan klic ${init.method} ${path}`)
    const [status, body] = typeof route === 'function' ? route(init) : route
    return typeof body === 'string' ? new Response(body, { status }) : Response.json(body, { status })
  }
  const api = createApi({ baseUrl: BASE_URL, email: 'agent@example.com', password: 'test-password', fetch, ...options })
  const server = createServer(api)
  const client = new Client({ name: 'test', version: '1.0.0' })
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await server.connect(serverTransport)
  await client.connect(clientTransport)
  context.after(() => client.close())

  return {
    calls,
    client,
    async call(name, args = {}) {
      const result = await client.callTool({ name, arguments: args })
      const { text } = result.content[0]
      return { isError: Boolean(result.isError), text, data: result.isError ? null : JSON.parse(text) }
    },
  }
}

test('server lists described tools and marks which ones only read', async (context) => {
  const { client } = await connect(context)
  const { tools } = await client.listTools()

  assert.deepEqual(
    Object.fromEntries(tools.map(tool => [tool.name, tool.annotations.readOnlyHint])),
    { isci_dogodke: true, moji_dogodki: true, zasedenost_dogodka: true, ustvari_dogodek: false, objavi_dogodek: false },
  )
  assert.ok(tools.every(tool => tool.description && tool.inputSchema.type === 'object'))
})

test('instructions tell the agent which backend is connected', async (context) => {
  const { client } = await connect(context)
  assert.match(client.getInstructions(), /Povezan backend: localhost:3000$/)
})

test('data model resource contains the current database schema', async (context) => {
  const { client } = await connect(context)
  const { contents } = await client.readResource({ uri: 'eventflow://podatkovni-model' })
  const schema = await readFile(new URL('../../backend/database/schema.sql', import.meta.url), 'utf8')

  assert.ok(contents[0].text.includes(schema.trim()))
  assert.match(contents[0].text, /WAITLISTED \(čakalna lista\)/)
})

test('event search sends filters without signing in', async (context) => {
  const { call, calls } = await connect(context, {
    'GET /events?search=jazz+%26+blues&categoryId=1&date=2099-03-01': [200, { events: [event] }],
  })
  const result = await call('isci_dogodke', { iskanje: 'jazz & blues', kategorija_id: 1, datum: '2099-03-01' })

  assert.equal(result.data.dogodki[0].naslov, 'Jazz večer')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].authorization, undefined)
})

test('own events can be filtered by status', async (context) => {
  const { call } = await connect(context, {
    'GET /events/my': [200, { events: [event, { ...event, id: 43, status: 'PUBLISHED' }] }],
  })
  const result = await call('moji_dogodki', { status: 'PUBLISHED' })
  assert.deepEqual(result.data.dogodki.map(({ id }) => id), [43])
})

test('occupancy returns counts without participant data', async (context) => {
  const { call } = await connect(context, {
    'GET /events/42/registrations': [200, {
      event,
      registrations: [{ first_name: 'Ana', last_name: 'Novak', email: 'ana@example.com' }],
      counts: { confirmed_count: 7, waitlisted_count: 2, cancelled_count: 1 },
    }],
    'GET /events/my': [200, { events: [event] }],
  })
  const result = await call('zasedenost_dogodka', { dogodek_id: 42 })

  assert.deepEqual(result.data, {
    dogodek_id: 42, naslov: 'Jazz večer', status: 'DRAFT', najvec_udelezencev: 10,
    potrjene: 7, na_cakalni_listi: 2, odpovedane: 1, prosta_mesta: 3,
  })
  assert.doesNotMatch(result.text, /Ana|ana@example\.com/)
})

test('event creation signs in and maps arguments to the API', async (context) => {
  const { call, calls } = await connect(context, { 'POST /events': [201, { message: 'Ustvarjeno.', event }] })
  const result = await call('ustvari_dogodek', newEvent)

  assert.equal(result.data.dogodek.id, 42)
  assert.deepEqual(calls[0].body, { email: 'agent@example.com', password: 'test-password' })
  assert.equal(calls[1].authorization, 'Bearer token-1')
  assert.deepEqual(calls[1].body, {
    title: 'Jazz večer', location: 'Maribor', startDate: newEvent.zacetek, endDate: newEvent.konec,
    registrationDeadline: newEvent.rok_za_prijavo, maxParticipants: 10, categoryId: 1,
  })
})

const invalidArguments = [
  ['a blank title', 'ustvari_dogodek', { ...newEvent, naslov: '   ' }],
  ['a time without an offset', 'ustvari_dogodek', { ...newEvent, zacetek: '2099-03-01T18:00:00' }],
  ['an end before the start', 'ustvari_dogodek', { ...newEvent, konec: '2099-03-01T17:00:00+01:00' }],
  ['a deadline after the start', 'ustvari_dogodek', { ...newEvent, rok_za_prijavo: '2099-03-02T12:00:00+01:00' }],
  ['no participants', 'ustvari_dogodek', { ...newEvent, najvec_udelezencev: 0 }],
  ['an unknown argument', 'ustvari_dogodek', { ...newEvent, status: 'PUBLISHED' }],
  ['a path instead of an event ID', 'objavi_dogodek', { dogodek_id: '42/../43' }],
  ['a negative event ID', 'zasedenost_dogodka', { dogodek_id: -1 }],
  ['an impossible date', 'isci_dogodke', { datum: '2099-02-31' }],
]
for (const [description, tool, args] of invalidArguments) {
  test(`${tool} rejects ${description} without calling the backend`, async (context) => {
    const { call, calls } = await connect(context)
    assert.equal((await call(tool, args)).isError, true)
    assert.equal(calls.length, 0)
  })
}

test('publishing returns the backend message when the event is not a draft', async (context) => {
  const message = 'Objaviti je mogoče samo osnutek dogodka.'
  const { call } = await connect(context, { 'PATCH /events/42/publish': [409, { message }] })
  const result = await call('objavi_dogodek', { dogodek_id: 42 })
  assert.deepEqual([result.isError, result.text], [true, message])
})

test('concurrent calls share one sign-in', async (context) => {
  const { call, calls } = await connect(context, { 'GET /events/my': [200, { events: [] }] })
  await Promise.all([call('moji_dogodki'), call('moji_dogodki')])
  assert.equal(calls.filter(({ route }) => route === 'POST /auth/login').length, 1)
})

test('expired token causes one new sign-in and one retry', async (context) => {
  let logins = 0
  const { call, calls } = await connect(context, {
    'POST /auth/login': () => [200, { token: `token-${++logins}` }],
    'GET /events/my': ({ headers }) => headers.Authorization === 'Bearer token-2'
      ? [200, { events: [event] }]
      : [401, { message: 'Seja je potekla.' }],
  })
  const result = await call('moji_dogodki')
  assert.equal(result.data.dogodki.length, 1)
  assert.equal(calls.length, 4)
})

test('rejected credentials are reported without exposing the password', async (context) => {
  const { call } = await connect(context, {
    'POST /auth/login': [401, { message: 'Napačen e-poštni naslov ali geslo.' }],
  })
  const result = await call('moji_dogodki')
  assert.equal(result.isError, true)
  assert.equal(result.text, 'Napačen e-poštni naslov ali geslo.')
})

test('missing credentials are reported without calling the backend', async (context) => {
  const { call, calls } = await connect(context, {}, { password: undefined })
  const result = await call('moji_dogodki')
  assert.match(result.text, /EVENTFLOW_PASSWORD/)
  assert.equal(calls.length, 0)
})

test('credentials are not sent over an unencrypted remote connection', async (context) => {
  const { call, calls } = await connect(context, {}, { baseUrl: 'http://example.com/api' })
  const result = await call('moji_dogodki')
  assert.match(result.text, /https/)
  assert.equal(calls.length, 0)
})

test('unreachable backend is reported and a write is not repeated', async (context) => {
  const { call, calls } = await connect(context, {
    'POST /events': () => { throw new TypeError('fetch failed') },
  })
  const result = await call('ustvari_dogodek', newEvent)
  assert.equal(result.text, 'Backend EventFlow ni dosegljiv. Pred ponovitvijo preveri, ali je bila sprememba že izvedena.')
  assert.equal(calls.filter(({ route }) => route === 'POST /events').length, 1)
})

test('response that is not JSON is reported with its status', async (context) => {
  const { call } = await connect(context, { 'GET /events?': [502, '<html>Bad gateway</html>'] })
  const result = await call('isci_dogodke')
  assert.equal(result.text, 'Backend je vrnil nepričakovan odgovor (502).')
})

test('started process serves tools over stdio with credentials from the environment', async (context) => {
  const requests = []
  const backend = createHttpServer((request, response) => {
    requests.push(request.url)
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify(request.url === '/api/auth/login' ? { token: 'token-1' } : { events: [event] }))
  }).listen(0, '127.0.0.1')
  await once(backend, 'listening')
  const client = new Client({ name: 'test', version: '1.0.0' })
  context.after(async () => {
    await client.close()
    backend.closeAllConnections()
    backend.close()
  })

  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../index.js', import.meta.url))],
    env: {
      EVENTFLOW_API_URL: `http://127.0.0.1:${backend.address().port}/api`,
      EVENTFLOW_EMAIL: 'agent@example.com',
      EVENTFLOW_PASSWORD: 'test-password',
    },
    stderr: 'ignore',
  }))
  const result = await client.callTool({ name: 'moji_dogodki', arguments: {} })

  assert.equal(JSON.parse(result.content[0].text).dogodki[0].id, 42)
  assert.deepEqual(requests, ['/api/auth/login', '/api/events/my'])
})
