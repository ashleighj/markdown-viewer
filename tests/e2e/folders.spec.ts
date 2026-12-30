import type { Page } from '@playwright/test'
import { test, expect } from './app'

// Phase 5: folders and search.

/** Counts how often each folder is listed. */
const countScans = (page: Page) =>
  page.evaluate(() => {
    const scans: Record<string, number> = {}
    Object.assign(window, { scans })
    const { values } = FileSystemDirectoryHandle.prototype
    FileSystemDirectoryHandle.prototype.values = function () {
      scans[this.name] = (scans[this.name] ?? 0) + 1
      return values.call(this)
    }
  })
const scansOf = (page: Page, name: string) =>
  page.evaluate((n) => (window as unknown as { scans: Record<string, number> }).scans[n] ?? 0, name)

test.fail('one unreadable subfolder does not hide the rest', async ({ app, page }) => {
  await page.evaluate(() => {
    const { values } = FileSystemDirectoryHandle.prototype
    FileSystemDirectoryHandle.prototype.values = function () {
      if (this.name === 'locked') throw new DOMException('Permission denied', 'NotAllowedError')
      return values.call(this)
    }
  })
  await app.addFolder({ 'a.md': '# File A\n', 'locked/b.md': '# File B\n' })
  await expect(app.tree('a.md')).toBeVisible()
})

test.fail('ignored folders are not scanned', async ({ app, page }) => {
  await countScans(page)
  await app.addFolder({ 'a.md': '# File A\n', 'node_modules/x/README.md': '# X\n' })
  await expect(app.tree('a.md')).toBeVisible()
  expect(await scansOf(page, 'node_modules')).toBe(0)
})

test.fail('hiding and showing the sidebar does not rescan', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await page.waitForTimeout(500)
  await countScans(page)
  await page.keyboard.press('ControlOrMeta+b')
  await expect(page.locator('aside')).toBeHidden()
  await page.keyboard.press('ControlOrMeta+b')
  await expect(app.tree('a.md')).toBeVisible()
  await page.waitForTimeout(500)
  expect(await scansOf(page, 'notes')).toBe(0)
})

test.fail('nested node_modules folders are ignored', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'pkg/readme.md': '# P\n', 'pkg/node_modules/x/README.md': '# X\n' })
  await app.tree('pkg').click()
  await expect(app.tree('readme.md')).toBeVisible()
  await expect(app.tree('node_modules')).toHaveCount(0)
})

test.fail('files in ignored dot folders are not searchable', async ({ app, page }) => {
  await app.addFolder({ 'a.md': 'needle\n', 'node_modules/.pnpm/x/README.md': 'needle\n' })
  await app.search().fill('needle')
  await expect(app.results().first()).toBeVisible()
  await expect(page.locator('aside [aria-live]')).toHaveText('1 result')
})

test.fail('folders with brackets in their name can be ignored', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n', '(auth)/b.md': '# File B\n' })
  await app.ignore('(auth)')
  await expect(app.tree('(auth)')).toHaveCount(0)
})

test.fail('all markdown extensions are listed', async ({ app }) => {
  await app.addFolder({ 'a.md': '# A\n', 'B.MD': '# B\n', 'c.markdown': '# C\n' })
  await expect(app.tree('a.md')).toBeVisible()
  await expect(app.tree('B.MD')).toBeVisible()
  await expect(app.tree('c.markdown')).toBeVisible()
})

test.fail('adding the same folder twice keeps one copy', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await page.locator('aside').getByRole('button', { name: 'Add Folder' }).click()
  await page.waitForTimeout(1_000)
  await expect(app.tree('a.md')).toHaveCount(1)
})

// Phase 2 adds the first fix; phase 5 completes it.
test.fail('search works after a reload', async ({ app }) => {
  await app.addFolder({ 'a.md': 'needle\n' })
  await app.reload()
  await app.search().fill('needle')
  await expect(app.results()).toHaveCount(1)
})

test.fail('search finds text added on disk', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await app.writeFiles({ 'a.md': 'needle\n' })
  await page.waitForTimeout(11_500) // one scan
  await app.search().fill('needle')
  await expect(app.results()).toHaveCount(1)
})

test.fail('newly ignored files leave the search results', async ({ app, page }) => {
  await app.addFolder({ 'a.md': 'needle\n', 'b.md': '# File B\n' })
  await app.ignore('a.md')
  await expect(app.tree('a.md')).toHaveCount(0)
  await app.search().fill('needle')
  await page.waitForTimeout(1_000) // past the typing delay
  await expect(app.results()).toHaveCount(0)
})

test.fail('search finds file names', async ({ app, page }) => {
  await app.addFolder({ 'budget.md': '# Money\n', 'b.md': '# File B\n' })
  await app.search().fill('budget')
  await expect(page.locator('aside [aria-live]')).toHaveText('1 result')
})

test.fail('a search result opens at its line', async ({ app }) => {
  await app.addFolder({ 'a.md': `# File A\n\n${'text\n\n'.repeat(80)}needle\n` })
  await app.search().fill('needle')
  await app.results().click()
  await expect(app.body()).toContainText('File A')
  await expect(app.body().getByText('needle')).toBeInViewport()
})

test.fail('search results show & correctly', async ({ app, page }) => {
  await app.addFolder({ 'a.md': 'amp & more\n' })
  await app.search().fill('amp')
  await expect(app.results().first()).toBeVisible()
  await expect(page.locator('aside').getByText('amp & more', { exact: true })).toBeVisible()
})
