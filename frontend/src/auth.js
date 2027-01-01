const STORAGE_KEY = 'eventflow.session'

function decodePayload(token) {
  const payload = token.split('.')[1]
  const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
  const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0))

  return JSON.parse(new TextDecoder().decode(bytes))
}

// Podpis žetona preverja backend. Frontend iz žetona prebere samo čas
// poteka, da ne prikazuje seje, ki je backend ne bi več sprejel.
export function loadSession() {
  try {
    const session = JSON.parse(localStorage.getItem(STORAGE_KEY))

    if (!session?.token || !session.user) return null

    const { exp } = decodePayload(session.token)

    if (!exp || exp * 1000 <= Date.now()) {
      localStorage.removeItem(STORAGE_KEY)
      return null
    }

    return session
  } catch {
    localStorage.removeItem(STORAGE_KEY)
    return null
  }
}

export function saveSession({ token, user }) {
  const session = { token, user }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  return session
}

export function clearSession() {
  localStorage.removeItem(STORAGE_KEY)
}
