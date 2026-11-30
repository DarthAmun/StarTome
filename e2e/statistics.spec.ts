import { expect, test } from '@playwright/test'

/** The Statistics page counts a fresh campaign's entries; ranking by links is unit-tested (tests/statistics.test.ts). */
test('statistics count a fresh campaign\'s entries', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('/')
  await page.getByLabel('New campaign name').fill('Counted')
  await page.getByRole('button', { name: 'Begin' }).click()
  await expect(page.getByRole('heading', { name: 'Counted' })).toBeVisible()

  const command = async (text: string) => {
    await page.keyboard.press('Control+k')
    const bar = page.getByPlaceholder('Go to a place, find an entry, look up a rule…')
    await bar.fill(text)
    await page.keyboard.press('Enter')
    await expect(bar).toBeHidden()
  }
  await command('new npc Mara')
  await command('new note Plans')
  await command('new location Gate')
  await page.keyboard.press('Escape')

  await page.getByRole('link', { name: 'Statistics' }).click()
  const stats = page.getByTestId('statistics')
  await expect(stats.getByTestId('tile-Entries')).toContainText('3')
  await expect(stats.getByText('Entries written')).toBeVisible()
  await expect(stats.getByText('No entry names another yet.')).toBeVisible()
  await page.screenshot({ path: 'test-results/shots/statistics.png' })
  expect(errors).toEqual([])
})
