import { test, expect, PNG } from './app'

// Opening, reloading and refreshing files.

const long = `# One\n\n${'text\n\n'.repeat(80)}# Two\n\n${'text\n\n'.repeat(80)}`
const big = `# Big\n\n${'lorem ipsum\n'.repeat(50_000)}`

test('a slow URL does not replace a file opened after it', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  app.mockUrl('https://ok.test/slow.md', { body: '# Slow page\n', delay: 1_000 })
  await app.openUrl('https://ok.test/slow.md')
  await app.open('a.md', 'File A')
  await page.waitForTimeout(1_500)
  await expect(app.main()).not.toContainText('Slow page')
})

test('an edit on disk appears without reopening the file', async ({ app }) => {
  await app.addFolder({ 'a.md': '# Before\n' })
  await app.open('a.md', 'Before')
  await app.writeFiles({ 'a.md': '# After\n' })
  await expect(app.body()).toContainText('After', { timeout: 4_000 })
})

test('a click reads the file once', async ({ app, page }) => {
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

test('a reload that needs permission offers to reconnect', async ({ app, page }) => {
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

test('Back from a missing file shows the previous file', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n\n[gone](missing.md)\n' })
  await app.open('a.md', 'File A')
  await app.body().getByText('gone').click()
  await expect(app.main()).toContainText('not found')
  await page.goBack()
  await expect(app.body()).toContainText('File A')
})

test('the contents panel follows scrolling', async ({ app, page }) => {
  await app.addFolder({ 'a.md': long, 'b.md': '# File B\n' })
  await app.open('b.md', 'File B') // the bug starts with the second file opened
  await app.open('a.md', 'One')
  await app.body().getByRole('heading', { name: 'Two' }).evaluate((h) => h.scrollIntoView())
  await expect(page.getByRole('navigation', { name: 'Table of contents' }).locator('[aria-current]')).toHaveText('Two')
})

test('the large file warning names the new file', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'big.md': big })
  await app.open('a.md', 'File A')
  await app.open('big.md', 'slow to render')
  await expect(page).toHaveTitle(/big\.md/)
})

test('large URLs show the warning too', async ({ app }) => {
  app.mockUrl('https://ok.test/big.md', big)
  await app.openUrl('https://ok.test/big.md')
  await expect(app.main()).toContainText('slow to render')
})

test('a file name containing % survives a reload', async ({ app }) => {
  await app.addFolder({ '100%.md': '# Percent\n' })
  await app.open('100%.md', 'Percent')
  await app.reload()
  await expect(app.body()).toContainText('Percent')
})

const contents = (page: import('@playwright/test').Page) =>
  page.getByRole('navigation', { name: 'Table of contents' })

test('quick clicks end on the last file', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'b.md': '# File B\n', 'c.md': '# File C\n' })
  for (let i = 0; i < 4; i++) for (const name of ['a.md', 'b.md', 'c.md']) await app.tree(name).click()
  await expect(app.body()).toHaveText('File C')
  await expect(app.tree('c.md')).toHaveAttribute('aria-selected', 'true')
})

test('an edit keeps the scroll position, even below images', async ({ app, page }) => {
  // A tall picture, so losing its height would move the page.
  const tall = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="3000"/>'
  const doc = (word: string) =>
    `# Top\n\n![tall](tall.svg)\n\n\`\`\`js\nconst a = 1\n\`\`\`\n\n${word}\n\n${'text\n\n'.repeat(40)}`
  await app.addFolder({ 'a.md': doc('Before'), 'tall.svg': tall })
  await app.open('a.md', 'Before')
  await expect(app.body().locator('img')).toHaveJSProperty('naturalHeight', 3000)
  await expect(app.body().locator('.shiki')).toBeVisible()
  await app.body().getByText('Before').evaluate((el) => el.scrollIntoView())
  const top = () => app.body().evaluate((el) => el.parentElement!.scrollTop)
  const before = await top()
  expect(before).toBeGreaterThan(2_900)
  // Also catches a jump that is corrected afterwards.
  await app.body().evaluate((el) => {
    const w = window as unknown as { lowest: number }
    w.lowest = Infinity
    el.parentElement!.addEventListener('scroll', (e) => {
      w.lowest = Math.min(w.lowest, (e.target as HTMLElement).scrollTop)
    })
  })
  await app.writeFiles({ 'a.md': doc('After') })
  await expect(app.body()).toContainText('After', { timeout: 4_000 })
  await page.waitForTimeout(300)
  expect(await top()).toBe(before)
  expect(await page.evaluate(() => (window as unknown as { lowest: number }).lowest)).toBeGreaterThanOrEqual(before)
})

test('an edit does not jump back to a linked section', async ({ app }) => {
  const doc = (word: string) => `# Top\n\n[jump](#far)\n\n${word}\n\n${'text\n\n'.repeat(80)}## Far\n`
  await app.addFolder({ 'a.md': doc('Before') })
  await app.open('a.md', 'Before')
  await app.body().getByText('jump').click()
  await expect(app.body().getByRole('heading', { name: 'Far' })).toBeInViewport()
  await app.body().getByRole('heading', { name: 'Top' }).evaluate((h) => h.scrollIntoView())
  await app.writeFiles({ 'a.md': doc('After') })
  await expect(app.body()).toContainText('After', { timeout: 4_000 })
  await expect(app.body().getByRole('heading', { name: 'Top' })).toBeInViewport()
})

test('an edited deck stays on its slide', async ({ app, page }) => {
  const deck = (word: string) => `---\nmarp: true\n---\n\n# One\n\n---\n\n# ${word}\n`
  await app.addFolder({ 'deck.md': deck('Before') })
  await app.open('deck.md', 'One')
  await page.keyboard.press('ArrowRight')
  await app.waitForText('Before')
  await app.writeFiles({ 'deck.md': deck('After') })
  await expect(app.main()).toContainText('After', { timeout: 4_000 })
  await expect(page.locator('.marp-counter')).toHaveText('2 / 2')
})

test('a deleted file stays on screen with a notice, and recovers', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await app.open('a.md', 'File A')
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    await (await root.getDirectoryHandle('notes')).removeEntry('a.md')
  })
  await expect(app.main().getByRole('status')).toContainText('moved or deleted', { timeout: 7_000 })
  await expect(app.body()).toContainText('File A')
  await app.writeFiles({ 'a.md': '# Restored\n' })
  await expect(app.body()).toContainText('Restored', { timeout: 4_000 })
  await expect(app.main().getByRole('status')).toHaveCount(0)
})

test('reconnecting opens the file that was asked for', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await app.open('a.md', 'File A')
  await page.addInitScript(() => {
    let allowed = false
    FileSystemDirectoryHandle.prototype.queryPermission = async () => (allowed ? 'granted' : 'prompt')
    FileSystemDirectoryHandle.prototype.requestPermission = async () => {
      if (!navigator.userActivation.isActive) throw new DOMException('No click', 'SecurityError')
      allowed = true
      return 'granted'
    }
  })
  await page.reload()
  await app.main().getByRole('button', { name: 'Reconnect to notes' }).click()
  await expect(app.body()).toContainText('File A')
  await expect(page.locator('aside').first()).not.toContainText('Reconnect')
})

test('the contents panel tracks long sections, the end, and clicks', async ({ app, page }) => {
  await app.addFolder({ 'a.md': `${long}# Three\n\n## Four\n\nend\n`, 'big.md': big })
  await app.open('a.md', 'One')
  const active = contents(page).locator('[aria-current]')
  const scrollTo = (y: number) => app.body().evaluate((el, y) => el.parentElement!.scrollTo(0, y), y)
  await expect(active).toHaveText('One')
  await scrollTo(1_500) // no heading in view
  await expect(active).toHaveText('One')
  await scrollTo(100_000)
  await expect(active).toHaveText('Four')
  await contents(page).getByText('Three').click() // too near the end to reach the top
  await page.waitForTimeout(500)
  await expect(active).toHaveText('Three')
  await app.open('big.md', 'slow to render')
  await expect(contents(page)).toHaveCount(0)
})

test('a web page is explained, and can be rendered anyway', async ({ app }) => {
  app.mockUrl('https://ok.test/page', { body: '<h1>Web page</h1>', contentType: 'text/html; charset=utf-8' })
  await app.openUrl('https://ok.test/page')
  await expect(app.main()).toContainText('not a markdown file')
  await app.main().getByRole('button', { name: 'Render anyway' }).click()
  await expect(app.body().getByRole('heading')).toHaveText('Web page')
})

test('a huge download is refused', async ({ app }) => {
  app.mockUrl('https://ok.test/huge.md', 'x'.repeat(11 * 1024 * 1024))
  await app.openUrl('https://ok.test/huge.md')
  await expect(app.main()).toContainText('over 10 MB')
})

test('links on a redirected page resolve from its final address', async ({ app, page }) => {
  await page.evaluate(() => {
    window.fetch = async () => {
      const response = new Response('# Moved\n\n[next](b.md)\n')
      Object.defineProperty(response, 'url', { value: 'https://new.test/docs/a.md' })
      return response
    }
  })
  await app.openUrl('https://old.test/a.md')
  await expect(app.body()).toContainText('Moved')
  await expect(app.body().getByText('next')).toHaveAttribute('href', /new\.test%2Fdocs%2Fb\.md|new\.test\/docs\/b\.md/)
})

test('a URL can be refreshed, and a failed refresh keeps the page', async ({ app, page }) => {
  app.mockUrl('https://ok.test/a.md', '# First\n')
  await app.openUrl('https://ok.test/a.md')
  await expect(app.body()).toContainText('First')
  app.mockUrl('https://ok.test/a.md', '# Second\n')
  await app.main().getByRole('button', { name: 'Refresh' }).click()
  await expect(app.body()).toContainText('Second')
  app.mockUrl('https://ok.test/a.md', { body: '', status: 500 })
  await app.main().getByRole('button', { name: 'Refresh' }).click()
  await expect(page.getByRole('alert')).toContainText('Could not refresh')
  await expect(app.body()).toContainText('Second')
})

test('an image added later is not needed for the text to update', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n\n![p](p.png)\n', 'p.png': PNG })
  await app.open('a.md', 'File A')
  await app.writeFiles({ 'a.md': '# File A2\n\n![p](gone.png)\n\n```mermaid\nbad!!\n```\n' })
  await expect(app.body()).toContainText('File A2', { timeout: 4_000 })
  await expect(app.body()).toContainText('Image not found')
})
