import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'

const DAY = 24 * 60 * 60 * 1000
const PASSWORD = 'e2e-geslo-123'

// Enolična oznaka, da si testi v skupni bazi ne delijo računov in dogodkov.
export function uniqueName(name) {
  return `${name} ${randomUUID().slice(0, 8)}`
}

function uniqueEmail() {
  return `e2e-${randomUUID()}@example.com`
}

export function newParticipant(firstName, lastName = 'Testna') {
  return { firstName, lastName, email: uniqueEmail(), password: PASSWORD }
}

function daysFromNow(days) {
  return new Date(Date.now() + days * DAY)
}

// Zapis za polje datetime-local.
export function dateTimeInput(days) {
  return daysFromNow(days).toISOString().slice(0, 16)
}

async function call(request, method, path, { token, data } = {}) {
  const response = await request.fetch(`/api${path}`, {
    method,
    data,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  const body = await response.json()
  expect(response.ok(), `${method} ${path}: ${body.message}`).toBe(true)
  return body
}

// Predpriprava prek API-ja za korake, ki niso predmet testa.
export async function createParticipant(request, firstName, lastName) {
  const account = newParticipant(firstName, lastName)
  const { token } = await call(request, 'POST', '/users/register', { data: account })
  return { ...account, token }
}

export async function createOrganizer(request) {
  const account = { name: uniqueName('Društvo'), email: uniqueEmail(), password: PASSWORD }
  const { token } = await call(request, 'POST', '/organizations/register', { data: account })
  return { ...account, token }
}

export async function createPublishedEvent(request, organizer, details = {}) {
  const { event } = await call(request, 'POST', '/events', {
    token: organizer.token,
    data: {
      title: uniqueName('Dogodek'),
      location: 'Maribor',
      registrationDeadline: daysFromNow(7),
      startDate: daysFromNow(14),
      endDate: daysFromNow(15),
      maxParticipants: 10,
      categoryId: 1,
      ...details,
    },
  })
  await call(request, 'PATCH', `/events/${event.id}/publish`, { token: organizer.token })
  return event
}

export async function registerForEvent(request, participant, event) {
  await call(request, 'POST', `/events/${event.id}/register`, { token: participant.token })
}

export async function cancelRegistration(request, participant, event) {
  await call(request, 'PATCH', `/events/${event.id}/cancel-registration`, { token: participant.token })
}

// Koraki v brskalniku, ki jih uporablja več testov.
export async function signIn(page, account) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Prijava', exact: true }).click()
  await page.getByLabel('E-poštni naslov').fill(account.email)
  await page.getByLabel('Geslo').fill(account.password)
  await page.getByRole('button', { name: 'Prijavi se', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Odjava' })).toBeVisible()
}

export async function searchEvents(page, title, category) {
  await page.getByRole('banner').getByRole('button', { name: 'Odkrij dogodke' }).click()
  await page.getByLabel('Išči dogodek').fill(title)
  if (category) await page.getByLabel('Kategorija').selectOption({ label: category })

  // Seznam se pred iskanjem naloži brez filtra, zato počakamo na odgovor iskanja.
  const response = page.waitForResponse((candidate) =>
    new URL(candidate.url()).pathname === '/api/events' && new URL(candidate.url()).search !== '')
  await page.getByRole('button', { name: 'Išči dogodke' }).click()
  await response
}

export async function openMyRegistrations(page) {
  await page.getByRole('banner').getByRole('button', { name: 'Moje prijave' }).click()
}

export function eventCard(page, title) {
  return page.getByRole('article').filter({ has: page.getByRole('heading', { name: title }) })
}
