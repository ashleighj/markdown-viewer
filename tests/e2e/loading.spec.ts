import { test, expect } from './app'

// Opening, reloading and refreshing files.

const long = `# One\n\n${'text\n\n'.repeat(80)}# Two\n\n${'text\n\n'.repeat(80)}`
const big = `# Big\n\n${'lorem ipsum\n'.repeat(50_000)}`

test.fail('a slow URL does not replace a file opened after it', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  app.mockUrl('https://ok.test/slow.md', { body: '# Slow page\n', delay: 1_000 })
  await app.openUrl('https://ok.test/slow.md')
  await app.open('a.md', 'File A')
  await page.waitForTimeout(1_500)
  await expect(app.main()).not.toContainText('Slow page')
})

test.fail('an edit on disk appears without reopening the file', async ({ app }) => {
  await app.addFolder({ 'a.md': '# Before\n' })
  await app.open('a.md', 'Before')
  await app.writeFiles({ 'a.md': '# After\n' })
  await expect(app.body()).toContainText('After', { timeout: 4_000 })
})

test.fail('a click reads the file once', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await page.evaluate(() => {
    Object.assign(window, { reads: 0 })
    const { getFile } = FileSystemFileHandle.prototype
    FileSystemFileHandle.prototype.getFile = function () {
      ;(window as unknown as { reads: number }).reads++
      return getFile.call(this)
    }
  })
  await app.open('a.md', 'File A')
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => (window as unknown as { reads: number }).reads)).toBe(1)
})

test.fail('a reload that needs permission offers to reconnect', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await app.open('a.md', 'File A')
  await page.addInitScript(() => {
    // Chrome's answers before the person clicks anything.
    FileSystemDirectoryHandle.prototype.queryPermission = async () => 'prompt'
    FileSystemDirectoryHandle.prototype.requestPermission = async () => {
      throw new DOMException('User activation is required', 'SecurityError')
    }
  })
  await page.reload()
  await expect(page.locator('aside')).toContainText('Reconnect')
  await expect(app.main().getByRole('button', { name: /reconnect/i })).toBeVisible()
})

test.fail('Back from a missing file shows the previous file', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n\n[gone](missing.md)\n' })
  await app.open('a.md', 'File A')
  await app.body().getByText('gone').click()
  await expect(app.main()).toContainText('not found')
  await page.goBack()
  await expect(app.body()).toContainText('File A')
})

test.fail('the contents panel follows scrolling', async ({ app, page }) => {
  await app.addFolder({ 'a.md': long, 'b.md': '# File B\n' })
  await app.open('b.md', 'File B') // the bug starts with the second file opened
  await app.open('a.md', 'One')
  await app.body().getByRole('heading', { name: 'Two' }).evaluate((h) => h.scrollIntoView())
  await expect(page.getByRole('navigation', { name: 'Table of contents' }).locator('.text-blue-600')).toHaveText('Two')
})

test.fail('the large file warning names the new file', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'big.md': big })
  await app.open('a.md', 'File A')
  await app.open('big.md', 'slow to render')
  await expect(page).toHaveTitle(/big\.md/)
})

test.fail('large URLs show the warning too', async ({ app }) => {
  app.mockUrl('https://ok.test/big.md', big)
  await app.openUrl('https://ok.test/big.md')
  await expect(app.main()).toContainText('slow to render')
})

test.fail('a file name containing % survives a reload', async ({ app }) => {
  await app.addFolder({ '100%.md': '# Percent\n' })
  await app.open('100%.md', 'Percent')
  await app.reload()
  await expect(app.body()).toContainText('Percent')
})
