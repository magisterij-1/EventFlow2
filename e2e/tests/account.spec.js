import { expect, test } from '@playwright/test'
import { newParticipant, signIn } from '../helpers.js'

test('participant registers, signs out, signs back in and stays signed in after reload', async ({ page }) => {
  const participant = newParticipant('Ana')
  const header = page.getByRole('banner')

  await page.goto('/')
  await page.getByRole('button', { name: 'Registracija', exact: true }).click()
  await page.getByRole('button', { name: /Udeleženec/ }).click()
  await page.getByLabel('Ime', { exact: true }).fill(participant.firstName)
  await page.getByLabel('Priimek').fill(participant.lastName)
  await page.getByLabel('E-poštni naslov').fill(participant.email)
  await page.getByLabel('Geslo').fill(participant.password)
  await page.getByRole('button', { name: 'Ustvari račun', exact: true }).click()
  await expect(header.getByText('Ana', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Odjava' }).click()
  await expect(page.getByRole('button', { name: 'Odjava' })).toBeHidden()

  await signIn(page, participant)
  await page.reload()

  await expect(header.getByText('Ana', { exact: true })).toBeVisible()
  await expect(header.getByText('Udeleženec')).toBeVisible()
  await expect(header.getByRole('button', { name: 'Moje prijave' })).toBeVisible()
})
