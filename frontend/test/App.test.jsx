import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'

const fetchMock = vi.fn()

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ events: [] }) })
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  window.history.replaceState({}, '', '/')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function openDiscover() {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Odkrij dogodke' }))
}

function createToken(expiresInSeconds = 3600) {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + expiresInSeconds }))
  return `header.${payload}.signature`
}

function signInAs(role, token = createToken()) {
  localStorage.setItem('eventflow.session', JSON.stringify({
    token,
    user: { id: 'user-1', email: 'ana@example.com', role, firstName: 'Ana' },
  }))
}

describe('Account navigation', () => {
  it('signs in with the login form and shows the participant navigation', async () => {
    const token = createToken()
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ token, user: { id: 'user-1', email: 'ana@example.com', role: 'PARTICIPANT', firstName: 'Ana' } }),
    })

    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Prijava' }))
    fireEvent.change(screen.getByLabelText('E-poštni naslov'), { target: { value: 'ana@example.com' } })
    fireEvent.change(screen.getByLabelText('Geslo'), { target: { value: 'test-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Prijavi se' }))

    const navbar = within(screen.getByRole('banner'))
    expect(await navbar.findByRole('button', { name: 'Moje prijave' })).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/login$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: 'ana@example.com', password: 'test-password' }),
      }),
    )
    expect(JSON.parse(localStorage.getItem('eventflow.session')).token).toBe(token)
  })

  it('shows the error returned for wrong credentials', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ message: 'Napačen e-poštni naslov ali geslo.' }),
    })

    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Prijava' }))
    fireEvent.change(screen.getByLabelText('E-poštni naslov'), { target: { value: 'ana@example.com' } })
    fireEvent.change(screen.getByLabelText('Geslo'), { target: { value: 'wrong-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Prijavi se' }))

    expect(await screen.findByText('Napačen e-poštni naslov ali geslo.')).toBeTruthy()
    expect(localStorage.getItem('eventflow.session')).toBeNull()
  })

  it('registers a participant with the registration form', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ token: createToken(), user: { id: 'user-1', email: 'ana@example.com', role: 'PARTICIPANT', firstName: 'Ana' } }),
    })

    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Registracija' }))
    fireEvent.click(screen.getByRole('button', { name: /udeleženec/i }))
    fireEvent.change(screen.getByLabelText('Ime'), { target: { value: 'Ana' } })
    fireEvent.change(screen.getByLabelText('Priimek'), { target: { value: 'Novak' } })
    fireEvent.change(screen.getByLabelText('E-poštni naslov'), { target: { value: 'ana@example.com' } })
    fireEvent.change(screen.getByLabelText('Geslo'), { target: { value: 'test-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ustvari račun' }))

    await waitFor(() => expect(screen.getByText('Ana')).toBeTruthy())
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/users\/register$/)
  })

  it('opens account selection from the registration link and clears the query parameter', () => {
    window.history.replaceState({}, '', '/?registration=1')
    render(<App />)
    expect(screen.getByRole('button', { name: /udeleženec/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /organizacija/i })).toBeTruthy()
    expect(window.location.search).toBe('')
  })

  it('shows event management actions for organizers', () => {
    signInAs('ORGANIZER')
    render(<App />)
    const navbar = within(screen.getByRole('banner'))
    expect(navbar.getByRole('button', { name: 'Moji dogodki' })).toBeTruthy()
    expect(navbar.getByRole('button', { name: 'Ustvari dogodek' })).toBeTruthy()
    expect(navbar.queryByRole('button', { name: 'Moje prijave' })).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('ignores an expired session', () => {
    signInAs('PARTICIPANT', createToken(-60))
    render(<App />)
    expect(screen.getByRole('button', { name: 'Prijava' })).toBeTruthy()
    expect(localStorage.getItem('eventflow.session')).toBeNull()
  })

  it('logs out and clears the stored session', () => {
    signInAs('PARTICIPANT')
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Odjava' }))
    expect(screen.getByRole('button', { name: 'Prijava' })).toBeTruthy()
    expect(localStorage.getItem('eventflow.session')).toBeNull()
  })

  it('sends the stored bearer token when loading participant registrations', async () => {
    signInAs('PARTICIPANT', 'stored-token.' + createToken().split('.')[1] + '.signature')
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ registrations: [] }) })
    render(<App />)
    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Moje prijave' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/registrations\/my$/),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: expect.stringMatching(/^Bearer stored-token\./) }),
      }),
    ))
  })
})

describe('Event discovery', () => {
  it('renders a published event returned by the API', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        events: [{
          id: 42,
          title: 'Jazz večer',
          start_date: '2027-03-20T19:00:00Z',
          location: 'Maribor',
          category_id: 1,
          category_name: 'Koncerti',
          organization_name: 'Kulturno društvo',
        }],
      }),
    })

    openDiscover()

    expect(await screen.findByRole('heading', { name: 'Jazz večer' })).toBeTruthy()
    expect(screen.getByRole('article').textContent).toContain('Maribor')
    expect(screen.getByText('1 dogodek')).toBeTruthy()
  })

  it('sends trimmed search text, the category, and the date to the API', async () => {
    openDiscover()
    await screen.findByRole('heading', { name: 'Trenutno ni dogodkov.' })

    fireEvent.change(screen.getByLabelText('Išči dogodek'), { target: { value: '  Jazz & blues  ' } })
    fireEvent.change(screen.getByLabelText('Kategorija'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Datum dogodka'), { target: { value: '2027-03-20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Išči dogodke' }))
    await screen.findByRole('heading', { name: 'Trenutno ni dogodkov.' })

    const url = new URL(fetchMock.mock.lastCall[0], window.location.origin)
    expect(url.pathname).toBe('/api/events')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      search: 'Jazz & blues',
      categoryId: '2',
      date: '2027-03-20',
    })
  })

  it('clears the filters and reloads the unfiltered list', async () => {
    openDiscover()
    await screen.findByRole('heading', { name: 'Trenutno ni dogodkov.' })

    const search = screen.getByLabelText('Išči dogodek')
    const category = screen.getByLabelText('Kategorija')
    const date = screen.getByLabelText('Datum dogodka')
    fireEvent.change(search, { target: { value: 'Jazz' } })
    fireEvent.change(category, { target: { value: '1' } })
    fireEvent.change(date, { target: { value: '2027-03-20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ponastavi' }))
    await screen.findByRole('heading', { name: 'Trenutno ni dogodkov.' })

    expect([search.value, category.value, date.value]).toEqual(['', '', ''])
    expect(new URL(fetchMock.mock.lastCall[0], window.location.origin).search).toBe('')
  })

  it('shows an error returned by the events API', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ message: 'Pri pridobivanju dogodkov je prišlo do napake.' }),
    })

    openDiscover()

    expect(await screen.findByText('Pri pridobivanju dogodkov je prišlo do napake.')).toBeTruthy()
  })
})
