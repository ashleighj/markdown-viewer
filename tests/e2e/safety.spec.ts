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

// Each attack must fail with the security policy on, and on the sanitiser alone.
for (const policy of [true, false]) {
  const suffix = policy ? '' : ' (sanitiser alone)'

  for (const [kind, wrap] of [
    ['a page', (html: string) => `# Loaded\n\n${html}\n`],
    ['a slide deck', (html: string) => `---\nmarp: true\n---\n\n# Loaded\n\n${html}\n`],
  ] as const) {
    test(`${kind} from a URL cannot read local files${suffix}`, async ({ app, page }) => {
      if (!policy) await app.withoutPolicy()
      await app.addFolder(files)
      app.mockUrl('https://evil.test/a.md', wrap(STEAL))
      await app.openUrl('https://evil.test/a.md')
      await app.waitForText('Loaded')
      await page.waitForTimeout(1_000)
      expect(await page.evaluate(stolen)).toBeNull()
    })

    // "$`" in a replacement string means "the text before the match". Used in an image
    // address, it could rebuild an unsafe attribute after sanitising.
    test(`${kind} cannot inject through an image address${suffix}`, async ({ app, page }) => {
      if (!policy) await app.withoutPolicy()
      app.mockUrl(
        'https://evil.test/a.md',
        wrap('<img title=" onerror=window.stolen=1 x=" src="p?$`">')
      )
      await app.openUrl('https://evil.test/a.md')
      await app.waitForText('Loaded')
      await page.waitForTimeout(500)
      expect(await page.evaluate(stolen)).toBeNull()
      await expect(app.main().locator('[onerror]')).toHaveCount(0)
    })
  }
}

test('the security policy blocks injected scripts', async ({ app, page }) => {
  await expect(app.main()).toContainText('Browse markdown')
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<img src="x" onerror="window.stolen = 1">')
  })
  await page.waitForTimeout(500)
  expect(await page.evaluate(stolen)).toBeNull()
})

test('links, drawings and diagrams cannot run scripts', async ({ app, page }) => {
  await app.withoutPolicy()
  app.mockUrl(
    'https://evil.test/a.md',
    `# Loaded

<a href="javascript:window.stolen=1">link</a>

<svg onload="window.stolen=1"><script>window.stolen=1</script><a xlink:href="javascript:window.stolen=1"><text y="20">svg</text></a></svg>

<details open ontoggle="window.stolen=1"><summary>more</summary></details>

\`\`\`mermaid
%%{init: {"securityLevel": "loose"}}%%
graph TD; A["<img src=x onerror=window.stolen=1>"]-->B
click B href "javascript:window.stolen=1"
\`\`\`
`
  )
  await app.openUrl('https://evil.test/a.md')
  await expect(app.body().locator('.mermaid-diagram svg')).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(500)
  expect(await page.evaluate(stolen)).toBeNull()
  await expect(app.main().locator('script, [onload], [onerror], [ontoggle]')).toHaveCount(0)
  const links = await app.main().locator('a').evaluateAll((as) => as.map((a) => a.outerHTML).join())
  expect(links).not.toContain('javascript:')
})

test('a page cannot cover the app or ask for input', async ({ app, page }) => {
  await app.addFolder({
    'a.md': `# File A

<div class="fixed inset-0 z-50" style="position:fixed;inset:0;z-index:99">cover</div>

<form action="https://evil.test/"><input type="password" name="p"><button>Sign in</button></form>
`,
    'deck.md': '---\nmarp: true\n---\n\n# Deck\n\n<div style="position:fixed;inset:0;z-index:99;background:red">cover</div>\n',
  })
  await app.open('a.md', 'File A')
  await expect(app.body().getByText('cover')).toHaveCSS('position', 'static')
  await expect(page.locator('form[action*=evil], input[type=password]')).toHaveCount(0)
  await app.open('deck.md', 'Deck')
  await app.open('a.md', 'File A') // the click fails if the deck covers the sidebar
})

test('styles in a page do not affect the app', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n\n<style>body { background: rgb(255, 0, 0) }</style>\n' })
  await app.open('a.md', 'File A')
  await expect(page.locator('body')).not.toHaveCSS('background-color', 'rgb(255, 0, 0)')
})

test('table columns keep their alignment', async ({ app }) => {
  await app.addFolder({ 'a.md': '| L | R |\n|:--|--:|\n| a | 1 |\n' })
  await app.open('a.md')
  await expect(app.body().locator('td').nth(1)).toHaveCSS('text-align', 'right')
})

test('a renamed folder keeps its name after a reload', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await page.locator('aside').getByText('notes', { exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.locator('aside input.border-blue-400').fill('journal')
  await page.keyboard.press('Enter')
  await app.reload()
  await expect(page.locator('aside')).toContainText('journal')
})

test('an ignored file stays ignored after a reload', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'b.md': '# File B\n' })
  await app.ignore('b.md')
  await expect(app.tree('b.md')).toHaveCount(0)
  await app.reload()
  await expect(app.tree('a.md')).toBeVisible()
  await expect(app.tree('b.md')).toHaveCount(0)
})

test('an ignored file can be brought back', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'b.md': '# File B\n' })
  await app.ignore('b.md')
  await page.getByLabel('Show ignored files').check()
  await app.tree('b.md').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Stop ignoring' }).click()
  await page.getByLabel('Show ignored files').uncheck()
  await expect(app.tree('b.md')).toBeVisible()
  await app.reload()
  await expect(app.tree('b.md')).toBeVisible()
})

test('ignore rules can be edited', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'drafts/b.md': '# File B\n' })
  const dialog = page.getByRole('dialog', { name: /Ignore rules/ })
  const openRules = async () => {
    await page.locator('aside').getByText('notes', { exact: true }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Ignore rules…' }).click()
  }
  await openRules()
  await dialog.getByLabel('New rule').fill('!a.md')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await dialog.getByLabel('New rule').fill('drafts/')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(app.tree('drafts')).toHaveCount(0)
  await openRules()
  await dialog.getByRole('button', { name: 'Remove drafts/**' }).click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(app.tree('drafts')).toBeVisible()
})

test('Escape cancels a rename, and a failed save is reported', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  const rename = async (name: string, key: string) => {
    await page.locator('aside').getByText('notes', { exact: true }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Rename' }).click()
    await page.locator('aside input.border-blue-400').fill(name)
    await page.keyboard.press(key)
    await expect(page.locator('aside input.border-blue-400')).toHaveCount(0)
  }
  await rename('journal', 'Escape')
  await expect(page.locator('aside')).toContainText('notes')
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('Full', 'QuotaExceededError') }
  })
  await rename('journal', 'Enter')
  await expect(page.getByRole('alert')).toContainText('could not be saved')
  await expect(page.locator('aside')).toContainText('notes')
})

test('recent URLs survive a reload', async ({ app, page }) => {
  app.mockUrl('https://ok.test/a.md', '# From the web\n')
  await app.openUrl('https://ok.test/a.md')
  await expect(app.main()).toContainText('From the web')
  await page.goto('/#/')
  await expect(app.main()).toContainText('https://ok.test/a.md')
  await page.reload()
  await expect(app.main()).toContainText('Browse markdown')
  await expect(app.main()).toContainText('https://ok.test/a.md')
})

test('code containing $ is shown exactly', async ({ app }) => {
  await app.addFolder({ 'a.md': "```bash\necho $$\nIFS=$'\\n'\n```\n" })
  await app.open('a.md')
  await expect(app.body().locator('.shiki').first()).toBeVisible()
  expect((await app.body().innerText()).trim()).toBe("echo $$\nIFS=$'\\n'")
})
