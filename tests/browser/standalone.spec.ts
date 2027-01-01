import { test, expect } from '@playwright/test'

test('opens in a regular browser and persists notes, versions, attachments and exports', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Browser workspace')).toBeVisible()
  await page.getByRole('button', { name: 'Notes', exact: true }).click()
  await page.getByText('New note').click()
  await page.getByLabel('Title').fill('Browser test')
  await page.getByLabel('Markdown').fill('Original text')
  await page.getByText('Save note').click()
  await page.reload()
  await page.getByRole('button', { name: 'Notes', exact: true }).click()
  await page.getByLabel('Search notes').fill('Original')
  await page.getByText('Browser test').click()
  await page.getByLabel('Markdown').fill('Revised text')
  await page.getByText('Save note').click()
  await page.getByLabel('Search notes').fill('Revised')
  await page.getByText('Browser test').click()
  await page.getByText('Version history').click()
  await expect(page.getByText(/Restore draft/)).toBeVisible()
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('local file') })
  await expect(page.getByText('sample.txt')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Evidence', exact: true }).click()
  const pending = page.waitForEvent('download')
  await page.getByTitle('Save attachment').click()
  expect((await pending).suggestedFilename()).toBe('sample.txt')
})
test('keeps startup errors visible and recovers when storage becomes available', async ({ page }) => {
  await page.addInitScript(() => {
    const real = indexedDB.open.bind(indexedDB)
    let blocked = true
    indexedDB.open = (name, version) => {
      if (blocked) {
        blocked = false
        throw new Error('Storage disabled')
      }
      return real(name, version)
    }
  })
  await page.goto('/')
  await expect(page.getByText(/Browser storage is unavailable/)).toBeVisible()
  await page.getByText('Retry').click()
  await expect(page.getByText('Browser workspace')).toBeVisible()
})
