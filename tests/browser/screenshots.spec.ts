import { test } from '@playwright/test'
import { openDesk } from './fixtures'
test('capture documentation screenshots', async ({ page }) => {
  test.skip(!process.env.BOUNTYDESK_SCREENSHOTS)
  await page.setViewportSize({ width: 1440, height: 940 })
  await openDesk(page)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'docs/overview.png' })
  await page.getByRole('button', { name: 'Board', exact: true }).click()
  await page.screenshot({ path: 'docs/board.png' })
})
