import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import {
  cancelRegistration,
  createOrganizer,
  createParticipant,
  createPublishedEvent,
  dateTimeInput,
  eventCard,
  registerForEvent,
  searchEvents,
  signIn,
  uniqueName,
} from '../helpers.js'

test('organizer creates a draft that visitors can find only after it is published', async ({ browser, page, request }) => {
  const organizer = await createOrganizer(request)
  const title = uniqueName('Jesenski koncert')
  const visitorContext = await browser.newContext()
  const visitor = await visitorContext.newPage()

  await signIn(page, organizer)
  const header = page.getByRole('banner')
  await header.getByRole('button', { name: 'Ustvari dogodek' }).click()
  await page.getByLabel('Naziv dogodka').fill(title)
  await page.getByLabel('Opis dogodka').fill('Večer domače glasbe.')
  await page.getByLabel('Lokacija').fill('Maribor')
  await page.getByLabel('Začetek dogodka').fill(dateTimeInput(14))
  await page.getByLabel('Konec dogodka').fill(dateTimeInput(15))
  await page.getByLabel('Rok za prijavo').fill(dateTimeInput(7))
  await page.getByLabel('Največje število udeležencev').fill('20')
  await page.getByLabel('Kategorija').selectOption({ label: 'Koncerti' })
  await page.getByRole('button', { name: 'Shrani osnutek' }).click()
  await expect(page.getByText('Dogodek je bil uspešno ustvarjen kot osnutek.')).toBeVisible()

  await visitor.goto('/')
  await searchEvents(visitor, title)
  await expect(visitor.getByRole('heading', { name: 'Trenutno ni dogodkov.' })).toBeVisible()

  await header.getByRole('button', { name: 'Moji dogodki' }).click()
  const ownCard = eventCard(page, title)
  await expect(ownCard.getByText('Osnutek')).toBeVisible()
  await ownCard.getByRole('button', { name: 'Objavi dogodek' }).click()
  await expect(ownCard.getByText('Objavljeno')).toBeVisible()

  await visitor.reload()
  await searchEvents(visitor, title)
  const publicCard = eventCard(visitor, title)
  await expect(publicCard).toBeVisible()
  await expect(publicCard.getByText('Maribor')).toBeVisible()
  await expect(publicCard.getByText('Do 20 udeležencev')).toBeVisible()
  await visitorContext.close()
})

test('organizer reviews registrations and exports matching data to CSV', async ({ page, request }) => {
  const organizer = await createOrganizer(request)
  const event = await createPublishedEvent(request, organizer, { maxParticipants: 1 })
  const confirmed = await createParticipant(request, 'Ana', 'Novak')
  const waitlisted = await createParticipant(request, 'Bojan', 'Kovač')
  const cancelled = await createParticipant(request, 'Cvetka', 'Žagar')
  await registerForEvent(request, confirmed, event)
  await registerForEvent(request, waitlisted, event)
  await registerForEvent(request, cancelled, event)
  await cancelRegistration(request, cancelled, event)

  await signIn(page, organizer)
  await page.getByRole('banner').getByRole('button', { name: 'Moji dogodki' }).click()
  await eventCard(page, event.title).getByRole('button', { name: 'Pregled prijav' }).click()

  await expect(eventCard(page, 'Ana Novak').getByText('Potrjena', { exact: true })).toBeVisible()
  await expect(eventCard(page, 'Bojan Kovač').getByText('Čakalni seznam', { exact: true })).toBeVisible()
  await expect(eventCard(page, 'Cvetka Žagar').getByText('Odpovedana', { exact: true })).toBeVisible()
  for (const label of ['Potrjene prijave', 'Čakalni seznam', 'Odpovedane prijave']) {
    await expect(page.locator('.registration-count-card').filter({ hasText: label }).locator('strong')).toHaveText('1')
  }

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Izvozi CSV' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.csv$/)

  const csv = await readFile(await download.path(), 'utf8')
  const [header, ...rows] = csv.replace(/^\uFEFF/, '').trimEnd().split('\r\n')
  expect(header).toBe('Ime;Priimek;E-pošta;Status;Datum prijave')
  expect(rows.map((row) => row.split(';').slice(0, 4).join(';')).sort()).toEqual([
    `Ana;Novak;${confirmed.email};Potrjena`,
    `Bojan;Kovač;${waitlisted.email};Čakalni seznam`,
    `Cvetka;Žagar;${cancelled.email};Odpovedana`,
  ])
})
