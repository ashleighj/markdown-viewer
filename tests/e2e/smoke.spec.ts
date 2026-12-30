import { test, expect, PNG } from './app'

// Behaviour that works today and must keep working.

test('browses, renders and follows links between files', async ({ app }) => {
  await app.addFolder({
    'a.md': '# File A\n\n**bold** and [next](sub/b.md)\n\n![pic](p.png)\n',
    'sub/b.md': '# File B\n\n[back](../a.md)\n',
    'p.png': PNG,
  })
  await app.open('a.md', 'File A')
  await expect(app.body().locator('strong')).toHaveText('bold')
  await expect(app.body().locator('img')).toHaveJSProperty('naturalWidth', 1)
  await app.body().getByText('next').click()
  await expect(app.body()).toContainText('File B')
  await app.body().getByText('back').click()
  await expect(app.body()).toContainText('File A')
})

test('reopens the current file after a reload', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await app.open('a.md', 'File A')
  await app.reload()
  await expect(app.body()).toContainText('File A')
})

test('highlights code and draws diagrams', async ({ app }) => {
  await app.addFolder({ 'a.md': '```js\nconst a = 1\n```\n\n```mermaid\ngraph TD; A-->B\n```\n' })
  await app.open('a.md')
  await expect(app.body().locator('.shiki')).toContainText('const a = 1')
  await expect(app.body().locator('.mermaid-diagram svg')).toBeVisible()
})

test('searches a folder that was just added', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n\nneedle here\n', 'b.md': '# File B\n' })
  await app.search().fill('needle')
  await expect(app.results()).toHaveText(['needle'])
  await app.results().click()
  await expect(app.body()).toContainText('File A')
})

test('opens markdown from a URL, with relative links', async ({ app }) => {
  app.mockUrl('https://ok.test/docs/a.md', '# From the web\n\n[next](b.md)\n')
  app.mockUrl('https://ok.test/docs/b.md', '# Second page\n')
  await app.openUrl('https://ok.test/docs/a.md')
  await expect(app.body()).toContainText('From the web')
  await app.body().getByText('next').click()
  await expect(app.body()).toContainText('Second page')
})

test('shows a deck and moves between slides', async ({ app, page }) => {
  await app.addFolder({ 'deck.md': '---\nmarp: true\n---\n\n# One\n\n---\n\n# Two\n' })
  await app.open('deck.md', 'One')
  await expect(page.locator('.marp-counter')).toHaveText('1 / 2')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.marp-slide-wrapper')).toContainText('Two')
})
