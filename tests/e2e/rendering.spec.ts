import { test, expect, PNG } from './app'

// Links, images, code and markdown syntax.

test('code containing HTML entities is shown exactly', async ({ app }) => {
  await app.addFolder({ 'a.md': '```html\n&quot;x&quot;\n```\n' })
  await app.open('a.md')
  await expect(app.body().locator('.shiki')).toHaveText('&quot;x&quot;')
})

test('in-page links scroll to their heading', async ({ app, page }) => {
  await app.addFolder({ 'a.md': `# Top\n\n[jump](#far-section)\n\n${'text\n\n'.repeat(80)}## Far section\n` })
  await app.open('a.md', 'Top')
  await app.body().getByText('jump').click()
  await expect(page.getByRole('heading', { name: 'Far section' })).toBeInViewport()
})

test('an unknown address shows a message', async ({ app, page }) => {
  await page.goto('/#/nowhere')
  await expect(app.main()).toContainText('not found', { ignoreCase: true })
})

test('links to a section of another file open that file', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n\n[next](b.md#part)\n', 'b.md': '# File B\n\n## Part\n' })
  await app.open('a.md', 'File A')
  await app.body().getByText('next').click()
  await expect(app.body()).toContainText('File B')
})

test('links starting with / resolve from the workspace root', async ({ app }) => {
  await app.addFolder({ 'b.md': '# Root B\n', 'sub/a.md': '# File A\n\n[next](/b.md)\n' })
  await app.tree('sub').click()
  await app.open('a.md', 'File A')
  await app.body().getByText('next').click()
  await expect(app.body()).toContainText('Root B')
})

test('links to a folder open its README', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n\n[docs](docs/)\n', 'docs/README.md': '# Docs home\n' })
  await app.open('a.md', 'File A')
  await app.body().getByText('docs').click()
  await expect(app.body()).toContainText('Docs home')
})

test('email links are left to the browser', async ({ app }) => {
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

test('links to missing files are marked', async ({ app }) => {
  await app.addFolder({ 'a.md': '# File A\n\n[gone](missing.md)\n' })
  await app.open('a.md', 'File A')
  await expect(app.body().getByText('gone')).toHaveClass(/broken-link/)
})

for (const [label, file, src] of [
  ['a space', 'my pic.png', 'my%20pic.png'],
  ['an accent', 'café.png', 'café.png'],
  ['a query', 'pic.png', 'pic.png?raw=true'],
]) {
  test(`local images load when the address has ${label}`, async ({ app }) => {
    await app.addFolder({ 'a.md': `![pic](${src})\n`, [file]: PNG })
    await app.open('a.md')
    await expect(app.body().locator('img')).toHaveJSProperty('naturalWidth', 1)
  })
}

test('image memory is released when leaving a page', async ({ app, page }) => {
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

test('brackets in text are not turned into checkboxes', async ({ app }) => {
  await app.addFolder({ 'a.md': 'Read arr[x] and [x](https://ok.test/)\n\n- [x] done\n' })
  await app.open('a.md', 'done')
  await expect(app.body().locator('input[type=checkbox]')).toHaveCount(1)
})

test('front matter is not shown as a heading', async ({ app }) => {
  await app.addFolder({ 'a.md': '---\ntitle: Hello\n---\n\n# Real heading\n' })
  await app.open('a.md', 'Real heading')
  await expect(app.body().getByRole('heading')).toHaveText(['Real heading'])
})

test('an invalid diagram leaves nothing behind on the page', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n\n```mermaid\nnot a diagram !!\n```\n' })
  await app.open('a.md', 'not a diagram')
  await expect(page.locator('body > [id^=dmermaid]')).toHaveCount(0)
})

for (const lang of ['vue', 'c++', 'dockerfile']) {
  test(`${lang} code is highlighted`, async ({ app }) => {
    await app.addFolder({ 'a.md': `\`\`\`${lang}\nFROM x\n\`\`\`\n` })
    await app.open('a.md', 'FROM x')
    await expect(app.body().locator('.shiki')).toHaveCount(1)
  })
}

test('repeated and formatted headings get the ids GitHub would give', async ({ app, page }) => {
  await app.addFolder({
    'a.md': `# Top\n\n[second](#set-up-1) [code](#the-run-command) [old](#legacy)\n\n## Set up\n\n${'text\n\n'.repeat(60)}## Set up\n\n${'text\n\n'.repeat(60)}## The \`run\` command\n\n${'text\n\n'.repeat(60)}<a name="legacy"></a>Old anchor\n`,
  })
  await app.open('a.md', 'Top')
  for (const [link, target] of [
    ['second', app.body().getByRole('heading', { name: 'Set up' }).nth(1)],
    ['code', app.body().getByRole('heading', { name: 'The run command' })],
    ['old', app.body().getByText('Old anchor')],
  ] as const) {
    await app.body().getByRole('link', { name: link }).click()
    await expect(target).toBeInViewport()
    await page.goBack()
    await expect(app.body().getByRole('heading', { name: 'Top' })).toBeInViewport()
  }
})

test('clicking the same in-page link twice scrolls twice', async ({ app }) => {
  await app.addFolder({ 'a.md': `# Top\n\n[jump](#far)\n\n${'text\n\n'.repeat(80)}## Far\n` })
  await app.open('a.md', 'Top')
  const far = app.body().getByRole('heading', { name: 'Far' })
  await app.body().getByText('jump').click()
  await expect(far).toBeInViewport()
  await app.body().getByText('jump').scrollIntoViewIfNeeded()
  await expect(far).not.toBeInViewport()
  await app.body().getByText('jump').click()
  await expect(far).toBeInViewport()
})

test('a link opens at a section of another file', async ({ app }) => {
  await app.addFolder({
    'a.md': '# File A\n\n[next](sub/b.md#deep%20part)\n\n[exact](sub/b.md#deep-part)\n',
    'sub/b.md': `# File B\n\n${'text\n\n'.repeat(80)}## Deep part\n`,
  })
  await app.open('a.md', 'File A')
  await app.body().getByText('exact').click()
  await expect(app.body().getByRole('heading', { name: 'Deep part' })).toBeInViewport()
})

test('links that cannot open explain why', async ({ app, page }) => {
  await app.addFolder({
    'a.md': '# File A\n\n[script](run.py) [outside](../x.md) [empty](nothing/) [folder](docs/)\n',
    'docs/guide.md': '# Guide\n',
  })
  await app.open('a.md', 'File A')
  await app.body().getByText('script').click()
  await expect(page.getByRole('alert')).toContainText('run.py')
  await app.body().getByText('outside').click()
  await expect(page.getByRole('alert')).toContainText('outside the folder')
  await app.body().getByText('empty').press('Enter')
  await expect(page.getByRole('alert')).toContainText('No markdown files')
  await app.body().getByText('folder').click()
  await expect(app.tree('guide.md')).toBeVisible()
  await expect(app.body()).toContainText('File A')
})

test('web links open in a new tab', async ({ app }) => {
  await app.addFolder({ 'a.md': '[web](https://ok.test/)\n' })
  await app.open('a.md', 'web')
  await expect(app.body().getByText('web')).toHaveAttribute('target', '_blank')
  await expect(app.body().getByText('web')).toHaveAttribute('rel', /noopener/)
})

test('missing images show their path, and nothing asks the server for them', async ({ app, page }) => {
  const asked: string[] = []
  page.on('request', (r) => { if (/\.(png|jpg)/.test(r.url()) && !r.url().startsWith('blob:')) asked.push(r.url()) })
  await app.addFolder({
    'sub/a.md': `![one](gone.png)

<img src='../p.png' alt="two">

<picture><source srcset="../p.png 1x, gone.png 2x"><img src="../p.png" alt="three"></picture>
`,
    'p.png': PNG,
  })
  await app.tree('sub').click()
  await app.open('a.md', 'Image not found: sub/gone.png')
  await expect(app.body().locator('img')).toHaveCount(2)
  for (const img of await app.body().locator('img').all()) await expect(img).toHaveJSProperty('naturalWidth', 1)
  await expect(app.body().locator('source')).toHaveAttribute('srcset', /^blob:\S+ 1x$/)
  expect(asked).toEqual([])
})

test('images on a web page load from beside it', async ({ app }) => {
  app.mockUrl('https://ok.test/docs/a.md', '# Web\n\n![pic](img/p.png)\n')
  await app.openUrl('https://ok.test/docs/a.md')
  await expect(app.body().locator('img')).toHaveAttribute('src', 'https://ok.test/docs/img/p.png')
})

test('front matter can be opened, and a leading rule is not front matter', async ({ app }) => {
  await app.addFolder({
    'a.md': '---\ntitle: Hello\ntags: [x]\n---\n\n# File A\n',
    'b.md': '---\n\nIntro text\n\n---\n\n# File B\n',
  })
  await app.open('a.md', 'File A')
  await app.main().getByText('Document properties').click()
  await expect(app.main()).toContainText('title: Hello')
  await app.open('b.md', 'File B')
  await expect(app.body()).toContainText('Intro text')
  await expect(app.main()).not.toContainText('Document properties')
})

test('an invalid diagram says so and keeps its source', async ({ app }) => {
  await app.addFolder({ 'a.md': '```mermaid\nnot a diagram !!\n```\n\n```mermaid\ngraph TD; A-->B\n```\n' })
  await app.open('a.md', 'This diagram could not be drawn')
  await expect(app.body().locator('.mermaid-diagram svg')).toBeVisible()
  await expect(app.body().locator('pre')).toContainText('not a diagram !!')
})
