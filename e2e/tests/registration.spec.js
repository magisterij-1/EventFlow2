import { expect, test } from '@playwright/test'
import {
  createOrganizer,
  createParticipant,
  createPublishedEvent,
  eventCard,
  openMyRegistrations,
  searchEvents,
  signIn,
  uniqueName,
} from '../helpers.js'

test('participant filters events, registers and finds the registration after reload', async ({ page, request }) => {
  const organizer = await createOrganizer(request)
  const participant = await createParticipant(request, 'Ana')
  const name = uniqueName('Jesen')
  const concert = await createPublishedEvent(request, organizer, { title: `${name} koncert`, categoryId: 1 })
  const workshop = await createPublishedEvent(request, organizer, { title: `${name} delavnica`, categoryId: 3 })

  await signIn(page, participant)
  await searchEvents(page, name, 'Izobraževanje')
  const card = eventCard(page, workshop.title)
  await expect(card).toBeVisible()
  await expect(eventCard(page, concert.title)).toHaveCount(0)

  await card.getByRole('button', { name: 'Prijavi se na dogodek' }).click()
  await expect(card.getByText('Uspešno si prijavljen/a na dogodek!')).toBeVisible()

  await page.reload()
  await openMyRegistrations(page)
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(eventCard(page, workshop.title).getByText('Potrjena prijava')).toBeVisible()
})

test('first waitlisted participant gets the seat after a confirmed participant cancels', async ({ browser, page, request }) => {
  const organizer = await createOrganizer(request)
  const event = await createPublishedEvent(request, organizer, { maxParticipants: 1 })
  const first = await createParticipant(request, 'Ana')
  const second = await createParticipant(request, 'Bojan')
  const secondContext = await browser.newContext()
  const secondPage = await secondContext.newPage()

  await signIn(page, first)
  await searchEvents(page, event.title)
  await eventCard(page, event.title).getByRole('button', { name: 'Prijavi se na dogodek' }).click()
  await expect(page.getByText('Uspešno si prijavljen/a na dogodek!')).toBeVisible()

  await signIn(secondPage, second)
  await searchEvents(secondPage, event.title)
  await eventCard(secondPage, event.title).getByRole('button', { name: 'Prijavi se na dogodek' }).click()
  await expect(secondPage.getByText('Dogodek je poln. Uspešno si dodan/a na čakalni seznam.')).toBeVisible()
  await openMyRegistrations(secondPage)
  await expect(eventCard(secondPage, event.title).getByText('Čakalni seznam', { exact: true })).toBeVisible()

  page.once('dialog', (dialog) => dialog.accept())
  await openMyRegistrations(page)
  await eventCard(page, event.title).getByRole('button', { name: 'Odpovej prijavo' }).click()
  await expect(eventCard(page, event.title).getByText('Odpovedana')).toBeVisible()

  await secondPage.reload()
  await openMyRegistrations(secondPage)
  await expect(eventCard(secondPage, event.title).getByText('Potrjena prijava')).toBeVisible()
  await secondContext.close()
})
