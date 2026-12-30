import { test, expect, PNG } from './app'

// Links, images, code and markdown syntax.

test.fail('code containing HTML entities is shown exactly', async ({ app }) => {
  await app.addFolder({ 'a.md': '```html\n&quot;x&quot;\n```\n' })
  await app.open('a.md')
  await expect(app.body().locator('.shiki')).toHaveText('&quot;x&quot;')
})

test.fail('in-page links scroll to their heading', async ({ app, page }) => {
  await app.addFolder({ 'a.md': `# Top\n\n[jump](#far-section)\n\n${'text\n\n'.repeat(80)}## Far section\n` })
  await app.open('a.md', 'Top')
  await app.body().getByText('jump').click()
  await expect(page.getByRole('heading', { name: 'Far section' })).toBeInViewport()
})

test.fail('an unknown address shows a message', async ({ app, page }) => {
  await page.goto('/#/nowhere')
  await expect(app.main()).toContainText('not found', { ignoreCase: true })
})

test.fail('links to a section of another file open that file', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n\n[next](b.md#part)\n', 'b.md': '# File B\n\n## Part\n' })
  await app.open('a.md', 'File A')
  await app.body().getByText('next').click()
  await expect(app.body()).toContainText('File B')
})

test.fail('links starting with / resolve from the workspace root', async ({ app }) => {
  await app.addFolder({ 'b.md': '# Root B\n', 'sub/a.md': '# File A\n\n[next](/b.md)\n' })
  await app.tree('sub').click()
  await app.open('a.md', 'File A')
  await app.body().getByText('next').click()
  await expect(app.body()).toContainText('Root B')
})

test.fail('links to a folder open its README', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n\n[docs](docs/)\n', 'docs/README.md': '# Docs home\n' })
  await app.open('a.md', 'File A')
  await app.body().getByText('docs').click()
  await expect(app.body()).toContainText('Docs home')
})

test.fail('email links are left to the browser', async ({ app }) => {
  await app.addFolder({ 'a.md': '[mail](mailto:a@b.test)\n' })
  await app.open('a.md', 'mail')
  const allowed = await app.body().getByText('mail').evaluate((link) => {
    let prevented = true
    // Runs after the app's own handler, then stops the browser opening a mail app.
    window.addEventListener('click', (e) => { prevented = e.defaultPrevented; e.preventDefault() }, { once: true })
    ;(link as HTMLElement).click()
    return !prevented
  })
  expect(allowed).toBe(true)
})

test.fail('links to missing files are marked', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n\n[gone](missing.md)\n' })
  await app.open('a.md', 'File A')
  await expect(app.body().getByText('gone')).toHaveClass(/broken-link/)
})

for (const [label, file, src] of [
  ['a space', 'my pic.png', 'my%20pic.png'],
  ['an accent', 'café.png', 'café.png'],
  ['a query', 'pic.png', 'pic.png?raw=true'],
]) {
  test.fail(`local images load when the address has ${label}`, async ({ app }) => {
    await app.addFolder({ 'a.md': `![pic](${src})\n`, [file]: PNG })
    await app.open('a.md')
    await expect(app.body().locator('img')).toHaveJSProperty('naturalWidth', 1)
  })
}

test.fail('image memory is released when leaving a page', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '![pic](p.png)\n', 'b.md': '# File B\n', 'p.png': PNG })
  await page.evaluate(() => {
    const live = new Set<string>()
    Object.assign(window, { live })
    const { createObjectURL, revokeObjectURL } = URL
    URL.createObjectURL = (o) => { const u = createObjectURL.call(URL, o); live.add(u); return u }
    URL.revokeObjectURL = (u) => { live.delete(u); revokeObjectURL.call(URL, u) }
  })
  const live = () => page.evaluate(() => (window as unknown as { live: Set<string> }).live.size)
  await app.open('a.md')
  await expect.poll(live).toBeGreaterThan(0)
  await app.open('b.md', 'File B')
  await expect.poll(live, { timeout: 2_500 }).toBe(0)
})

test.fail('brackets in text are not turned into checkboxes', async ({ app }) => {
  await app.addFolder({ 'a.md': 'Read arr[x] and [x](https://ok.test/)\n\n- [x] done\n' })
  await app.open('a.md', 'done')
  await expect(app.body().locator('input[type=checkbox]')).toHaveCount(1)
})

test.fail('front matter is not shown as a heading', async ({ app }) => {
  await app.addFolder({ 'a.md': '---\ntitle: Hello\n---\n\n# Real heading\n' })
  await app.open('a.md', 'Real heading')
  await expect(app.body().getByRole('heading')).toHaveText(['Real heading'])
})

test.fail('an invalid diagram leaves nothing behind on the page', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n\n```mermaid\nnot a diagram !!\n```\n' })
  await app.open('a.md', 'not a diagram')
  await expect(page.locator('body > [id^=dmermaid]')).toHaveCount(0)
})

for (const lang of ['vue', 'c++', 'dockerfile']) {
  test.fail(`${lang} code is highlighted`, async ({ app }) => {
    await app.addFolder({ 'a.md': `\`\`\`${lang}\nFROM x\n\`\`\`\n` })
    await app.open('a.md', 'FROM x')
    await expect(app.body().locator('.shiki')).toHaveCount(1)
  })
}
