import type { Page } from '@playwright/test'
import { test, expect } from './app'

// Folders, ignore rules and search.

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

test('one unreadable subfolder does not hide the rest', async ({ app, page }) => {
  await page.evaluate(() => {
    const { values } = FileSystemDirectoryHandle.prototype
    FileSystemDirectoryHandle.prototype.values = function () {
      if (this.name === 'locked') throw new DOMException('Permission denied', 'NotAllowedError')
      return values.call(this)
    }
  })
  await app.addFolder({ 'a.md': '# File A\n', 'locked/b.md': '# File B\n' })
  await expect(app.tree('a.md')).toBeVisible()
  await expect(app.tree('locked')).toContainText('can’t read')
})

test('ignored folders are not scanned', async ({ app, page }) => {
  await countScans(page)
  await app.addFolder({ 'a.md': '# File A\n', 'node_modules/x/README.md': '# X\n' })
  await expect(app.tree('a.md')).toBeVisible()
  expect(await scansOf(page, 'node_modules')).toBe(0)
})

test('hiding and showing the sidebar does not rescan', async ({ app, page }) => {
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

test('nested node_modules folders are ignored', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'pkg/readme.md': '# P\n', 'pkg/node_modules/x/README.md': '# X\n' })
  await app.tree('pkg').click()
  await expect(app.tree('readme.md')).toBeVisible()
  await expect(app.tree('node_modules')).toHaveCount(0)
})

test('files in ignored dot folders are not searchable', async ({ app, page }) => {
  await app.addFolder({ 'a.md': 'needle\n', 'node_modules/.pnpm/x/README.md': 'needle\n' })
  await app.search().fill('needle')
  await expect(app.results().first()).toBeVisible()
  await expect(page.locator('aside [aria-live]')).toHaveText('1 result')
})

test('folders with brackets in their name can be ignored', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n', '(auth)/b.md': '# File B\n' })
  await app.ignore('(auth)')
  await expect(app.tree('(auth)')).toHaveCount(0)
})

test('all markdown extensions are listed', async ({ app }) => {
  await app.addFolder({ 'a.md': '# A\n', 'B.MD': '# B\n', 'c.markdown': '# C\n' })
  await expect(app.tree('a.md')).toBeVisible()
  await expect(app.tree('B.MD')).toBeVisible()
  await expect(app.tree('c.markdown')).toBeVisible()
})

test('adding the same folder twice keeps one copy', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await page.locator('aside').getByRole('button', { name: 'Add Folder' }).click()
  await page.waitForTimeout(1_000)
  await expect(app.tree('a.md')).toHaveCount(1)
})

test('search works after a reload', async ({ app }) => {
  await app.addFolder({ 'a.md': 'needle\n' })
  await app.reload()
  await app.search().fill('needle')
  await expect(app.results()).toHaveCount(1)
})

test('search finds text added on disk', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await app.writeFiles({ 'a.md': 'needle\n' })
  await app.search().fill('needle')
  await expect(app.results()).toHaveCount(1)
})

test('newly ignored files leave the search results', async ({ app, page }) => {
  await app.addFolder({ 'a.md': 'needle\n', 'b.md': '# File B\n' })
  await app.ignore('a.md')
  await expect(app.tree('a.md')).toHaveCount(0)
  await app.search().fill('needle')
  await page.waitForTimeout(1_000) // past the typing delay
  await expect(app.results()).toHaveCount(0)
})

test('search finds file names', async ({ app, page }) => {
  await app.addFolder({ 'budget.md': '# Money\n', 'b.md': '# File B\n' })
  await app.search().fill('budget')
  await expect(page.locator('aside [aria-live]')).toHaveText('1 result')
})

test('a search result opens at its line', async ({ app }) => {
  await app.addFolder({ 'a.md': `# File A\n\n${'text\n\n'.repeat(80)}needle\n` })
  await app.search().fill('needle')
  await app.results().click()
  await expect(app.body()).toContainText('File A')
  await expect(app.body().getByText('needle')).toBeInViewport()
})

test('search results show & correctly', async ({ app, page }) => {
  await app.addFolder({ 'a.md': 'amp & more\n' })
  await app.search().fill('amp')
  await expect(app.results().first()).toBeVisible()
  await expect(page.locator('aside').getByText('amp & more', { exact: true })).toBeVisible()
})

test('files added and removed on disk show up, without a second scan at once', async ({ app, page }) => {
  test.setTimeout(40_000)
  await app.addFolder({ 'a.md': '# File A\n', 'b.md': '# File B\n', 'old/c.md': '# C\n' })
  await countScans(page)
  await app.writeFiles({ 'new/d.md': '# File D\n' })
  await page.evaluate(async () => {
    const notes = await (await navigator.storage.getDirectory()).getDirectoryHandle('notes')
    await notes.removeEntry('b.md')
    await notes.removeEntry('old', { recursive: true })
  })
  await expect(app.tree('new')).toBeVisible({ timeout: 12_000 })
  await expect(app.tree('b.md')).toHaveCount(0)
  await expect(app.tree('old')).toHaveCount(0)
  expect(await scansOf(page, 'notes')).toBe(1)
})

test('open folders stay open when the sidebar is hidden', async ({ app, page }) => {
  await app.addFolder({ 'sub/deep/a.md': '# File A\n' })
  await app.tree('sub').click()
  await app.tree('deep').click()
  await page.keyboard.press('ControlOrMeta+b')
  await page.keyboard.press('ControlOrMeta+b')
  await expect(app.tree('a.md')).toBeVisible()
})

test('ignored folders are read only when opened', async ({ app, page }) => {
  await countScans(page)
  await app.addFolder({ 'a.md': '# File A\n', 'node_modules/x/README.md': '# Package\n' })
  await expect(page.locator('aside').first()).toContainText('notes1')
  await page.getByLabel('Show ignored files').check()
  await expect(app.tree('node_modules')).toBeVisible()
  expect(await scansOf(page, 'node_modules')).toBe(0)
  await app.tree('node_modules').click()
  await app.tree('x').click()
  await app.open('README.md', 'Package')
  await page.getByLabel('Show ignored files').uncheck()
  await expect(app.tree('node_modules')).toHaveCount(0)
})

test('a folder with only ignored files is hidden, and the count leaves them out', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# A\n', 'sub/b.md': '# B\n', 'sub/c.md': '# C\n' })
  await app.tree('sub').click()
  await expect(app.tree('sub')).toContainText('2')
  await app.ignore('b.md')
  await expect(app.tree('sub')).toContainText('1')
  await app.ignore('c.md')
  await expect(app.tree('sub')).toHaveCount(0)
  await page.getByLabel('Show ignored files').check()
  await expect(app.tree('c.md')).toBeVisible()
})

test('links into an ignored folder are not marked as missing, and open', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n\n[pkg](node_modules/x/README.md)\n', 'node_modules/x/README.md': '# Package\n' })
  await app.open('a.md', 'File A')
  await expect(app.body().getByText('pkg')).not.toHaveClass(/broken-link/)
  await app.body().getByText('pkg').click()
  await expect(app.body()).toContainText('Package')
})

test('search results: names first, Enter opens the first, arrows move', async ({ app, page }) => {
  await app.addFolder({
    'a.md': '# A\n\nabout budget here\n',
    'budget.md': '# Money\n',
    'budget/z.md': '# Zed\n',
  })
  await app.search().fill('BUDGET')
  const options = page.getByRole('option')
  await expect(options).toHaveCount(3)
  await expect(options.nth(0)).toContainText('budget.md')
  await expect(options.nth(1)).toContainText('budget/z.md')
  await expect(options.nth(2)).toContainText('about budget here')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(app.body()).toContainText('Zed')
  await app.search().fill('budget')
  await expect(options).toHaveCount(3)
  await page.keyboard.press('Enter')
  await expect(app.body()).toContainText('Money')
})

test('search does not say "no results" before it has looked', async ({ app, page }) => {
  await app.addFolder({ 'a.md': 'needle\n' })
  await page.evaluate(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    new MutationObserver(() => {
      const text = document.querySelector('aside [aria-live]')?.textContent
      if (text) seen.push(text.trim())
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await app.search().pressSequentially('needle', { delay: 60 })
  await expect(app.results()).toHaveCount(1)
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen)
  expect(seen.some((t) => t.includes('Searching'))).toBe(true)
  expect(seen.filter((t) => t.includes('No results'))).toEqual([])
  await app.search().press('Escape')
  await page.waitForTimeout(400)
  await expect(page.getByRole('option')).toHaveCount(0)
})

test('a result opens at a line of code, below images and front matter', async ({ app, page }) => {
  const tall = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="2500"/>'
  const code = Array.from({ length: 120 }, (_, i) => `const line${i} = ${i}`).join('\n')
  await app.addFolder({
    'a.md': `---\ntitle: findme\nother: 1\n---\n\n# File A\n\n![tall](tall.svg)\n\n\`\`\`js\n${code}\n\`\`\`\n\nafter\n`,
    'tall.svg': tall,
  })
  await app.search().fill('line97')
  await app.results().click()
  const line = app.body().locator('.line', { hasText: 'line97' })
  await expect(line).toBeInViewport()
  await expect(line).toHaveClass(/found-line/)
  await page.waitForTimeout(500)
  await expect(line).toBeInViewport() // still, once the picture has its height
  // A second match in the file that is already open
  await app.search().fill('findme')
  await app.results().click()
  await expect(app.main().getByText('title: findme')).toBeInViewport()
})
