import { test, expect } from './app'

// Unsafe content, and settings that must survive a reload.

// Reads a file through the folder handle that the app saved. Harmless: it only sets a
// variable, which the tests check.
const STEAL = `<img src="x" onerror="(async () => {
  const db = await new Promise((r) => { const q = indexedDB.open('keyval-store'); q.onsuccess = () => r(q.result) });
  const all = await new Promise((r) => { const q = db.transaction('keyval').objectStore('keyval').getAll(); q.onsuccess = () => r(q.result) });
  const dir = all.find((w) => w.directoryHandle).directoryHandle;
  window.stolen = await (await (await dir.getFileHandle('secret.txt')).getFile()).text()
})()">`.replace(/\n\s*/g, ' ')

const stolen = () => (window as unknown as { stolen?: string }).stolen ?? null
const files = { 'secret.txt': 'TOP SECRET', 'a.md': '# File A\n' }

test.fail('a page from a URL cannot read local files', async ({ app, page }) => {
  await app.addFolder(files)
  app.mockUrl('https://evil.test/a.md', `# Loaded\n\n${STEAL}\n`)
  await app.openUrl('https://evil.test/a.md')
  await expect(app.main()).toContainText('Loaded')
  await page.waitForTimeout(1_000)
  expect(await page.evaluate(stolen)).toBeNull()
})

test.fail('a slide deck cannot read local files', async ({ app, page }) => {
  await app.addFolder(files)
  app.mockUrl('https://evil.test/deck.md', `---\nmarp: true\n---\n\n# Loaded\n\n${STEAL}\n`)
  await app.openUrl('https://evil.test/deck.md')
  await expect(app.main()).toContainText('Loaded')
  await page.waitForTimeout(1_000)
  expect(await page.evaluate(stolen)).toBeNull()
})

test.fail('styles in a page do not affect the app', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n\n<style>body { background: rgb(255, 0, 0) }</style>\n' })
  await app.open('a.md', 'File A')
  await expect(page.locator('body')).not.toHaveCSS('background-color', 'rgb(255, 0, 0)')
})

// Works today. Guards against the sanitiser removing alignment.
test('table columns keep their alignment', async ({ app }) => {
  await app.addFolder({ 'a.md': '| L | R |\n|:--|--:|\n| a | 1 |\n' })
  await app.open('a.md')
  await expect(app.body().locator('td').nth(1)).toHaveCSS('text-align', 'right')
})

test.fail('a renamed folder keeps its name after a reload', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await page.locator('aside').getByText('notes', { exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.locator('aside input.border-blue-400').fill('journal')
  await page.keyboard.press('Enter')
  await app.reload()
  await expect(page.locator('aside')).toContainText('journal')
})

test.fail('an ignored file stays ignored after a reload', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'b.md': '# File B\n' })
  await app.ignore('b.md')
  await expect(app.tree('b.md')).toHaveCount(0)
  await app.reload()
  await expect(app.tree('a.md')).toBeVisible()
  await expect(app.tree('b.md')).toHaveCount(0)
})

test.fail('an ignored file can be brought back', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'b.md': '# File B\n' })
  await app.ignore('b.md')
  await page.getByLabel('Show ignored files').check()
  await app.tree('b.md').click({ button: 'right' })
  await expect(page.getByRole('menuitem', { name: 'Stop ignoring' })).toBeVisible()
})

test.fail('recent URLs survive a reload', async ({ app, page }) => {
  app.mockUrl('https://ok.test/a.md', '# From the web\n')
  await app.openUrl('https://ok.test/a.md')
  await expect(app.main()).toContainText('From the web')
  await page.goto('/#/')
  await expect(app.main()).toContainText('https://ok.test/a.md')
  await page.reload()
  await expect(app.main()).toContainText('Browse markdown')
  await expect(app.main()).toContainText('https://ok.test/a.md')
})

test.fail('code containing $ is shown exactly', async ({ app }) => {
  await app.addFolder({ 'a.md': "```bash\necho $$\nIFS=$'\\n'\n```\n" })
  await app.open('a.md')
  await expect(app.body().locator('.shiki').first()).toBeVisible()
  expect((await app.body().innerText()).trim()).toBe("echo $$\nIFS=$'\\n'")
})
