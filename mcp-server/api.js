// Odjemalec za obstoječi API backenda EventFlow. Prijavi se z računom agenta.

// Brezplačna storitev na Renderju se po neaktivnosti zaganja približno minuto.
const TIMEOUT_MS = 90_000
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]']

// Napaka z besedilom, ki ga je varno pokazati agentu.
export class ApiError extends Error {}

function parseBaseUrl(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new ApiError('EVENTFLOW_API_URL ni veljaven naslov.')
  }

  // Geslo in žeton se ne smeta prenašati prek nezaščitene povezave.
  const isLocal = url.protocol === 'http:' && LOCAL_HOSTS.includes(url.hostname)
  if (url.protocol !== 'https:' && !isLocal) {
    throw new ApiError('EVENTFLOW_API_URL mora uporabljati https. Izjema je lokalni backend.')
  }
  return value.replace(/\/+$/, '')
}

export function createApi({ baseUrl, email, password, fetch = globalThis.fetch }) {
  let pendingToken = null

  async function send(path, { method = 'GET', body, token } = {}) {
    const url = parseBaseUrl(baseUrl) + path
    const headers = {}
    if (body) headers['Content-Type'] = 'application/json'
    if (token) headers.Authorization = `Bearer ${token}`

    let response
    try {
      response = await fetch(url, {
        method,
        headers,
        body: body && JSON.stringify(body),
        // Preusmeritev bi lahko poverilnice poslala na drug naslov.
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch {
      const hint = method === 'GET' ? '' : ' Pred ponovitvijo preveri, ali je bila sprememba že izvedena.'
      throw new ApiError(`Backend EventFlow ni dosegljiv.${hint}`)
    }

    const data = await response.json().catch(() => null)
    return { response, data }
  }

  function unwrap({ response, data }) {
    if (!response.ok || !data) {
      throw new ApiError(data?.message || `Backend je vrnil nepričakovan odgovor (${response.status}).`)
    }
    return data
  }

  async function login() {
    if (!email || !password) {
      throw new ApiError('Manjkata EVENTFLOW_EMAIL in EVENTFLOW_PASSWORD. Nastavi ju po navodilih v mcp-server/README.md.')
    }
    const { token } = unwrap(await send('/auth/login', { method: 'POST', body: { email, password } }))
    return token
  }

  // Hkratni klici si delijo isto prijavo. Neuspešna prijava se ne shrani.
  function getToken() {
    pendingToken ??= login().catch((error) => {
      pendingToken = null
      throw error
    })
    return pendingToken
  }

  return {
    // Samo gostitelj, da agent ve, ali uporablja lokalno ali nameščeno aplikacijo.
    host: URL.parse(baseUrl)?.host ?? 'neveljaven naslov',

    // Javna pot, prijava ni potrebna.
    async publicRequest(path) {
      return unwrap(await send(path))
    },

    async request(path, options) {
      const current = getToken()
      let result = await send(path, { ...options, token: await current })

      // Žeton je potekel: backend zahteve ni izvedel, zato jo po novi prijavi enkrat ponovimo.
      if (result.response.status === 401) {
        if (pendingToken === current) pendingToken = null
        result = await send(path, { ...options, token: await getToken() })
      }
      return unwrap(result)
    },
  }
}
