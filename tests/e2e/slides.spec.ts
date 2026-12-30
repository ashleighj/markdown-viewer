import { test, expect, PNG } from './app'

// Marp slide decks.

const deck = (content: string) => `---\nmarp: true\n---\n\n${content}\n`

test('a full slide fits its frame', async ({ app, page }) => {
  await app.addFolder({ 'deck.md': deck(`# Title\n\n${'- point\n'.repeat(8)}- last point`) })
  await app.open('deck.md', 'Title')
  const frame = (await page.locator('.marp-slide-wrapper').boundingBox())!
  const last = (await page.getByText('last point').boundingBox())!
  expect(last.y + last.height).toBeLessThanOrEqual(frame.y + frame.height)
})

test('bullets are visible', async ({ app, page }) => {
  await app.addFolder({ 'deck.md': deck('# Title\n\n- point') })
  await app.open('deck.md', 'Title')
  await expect(page.locator('.marp-slide-wrapper li')).toHaveCSS('list-style-type', 'disc')
})

test('local background images load', async ({ app, page }) => {
  await app.addFolder({ 'deck.md': deck('![bg](p.png)\n\n# Title'), 'p.png': PNG })
  await app.open('deck.md', 'Title')
  // A locator also finds slides inside a shadow root.
  const background = () =>
    page.locator('.marp-slide-wrapper *').evaluateAll((els) =>
      els.map((el) => getComputedStyle(el).backgroundImage).find((image) => image !== 'none')
    )
  await expect.poll(background, { timeout: 2_500 }).toContain('blob:')
})

test('the search shortcut does not start fullscreen', async ({ app, page }) => {
  await app.addFolder({ 'deck.md': deck('# Title') })
  await app.open('deck.md', 'Title')
  await page.evaluate(() => {
    Object.assign(window, { fullscreen: 0 })
    Element.prototype.requestFullscreen = async () => {
      ;(window as unknown as { fullscreen: number }).fullscreen++
    }
  })
  await page.keyboard.press('ControlOrMeta+f')
  expect(await page.evaluate(() => (window as unknown as { fullscreen: number }).fullscreen)).toBe(0)
})

test('slides fit at every size and shape, and in fullscreen', async ({ app, page }) => {
  await app.addFolder({
    'wide.md': deck(`# Title\n\n${'- point\n'.repeat(8)}- last point`),
    'square.md': `---\nmarp: true\nsize: 4:3\n---\n\n# Classic\n\nlast point\n`,
  })
  const fits = async () => {
    const frame = (await page.locator('.marp-slide-wrapper').boundingBox())!
    const stage = (await page.locator('.marp-stage').boundingBox())!
    const last = (await page.getByText('last point').boundingBox())!
    expect(last.y + last.height).toBeLessThanOrEqual(frame.y + frame.height)
    expect(frame.width).toBeLessThanOrEqual(stage.width + 1)
    expect(frame.height).toBeLessThanOrEqual(stage.height + 1)
    return frame.width / frame.height
  }
  await app.open('wide.md', 'Title')
  for (const [width, height] of [[1300, 800], [900, 600], [900, 1100], [1800, 500]]) {
    await page.setViewportSize({ width, height })
    expect(await fits()).toBeCloseTo(16 / 9, 1)
  }
  await page.keyboard.press('f')
  await expect(page.locator('.marp-deck')).toHaveClass(/is-fullscreen/)
  await fits()
  await page.keyboard.press('f')
  await expect(page.locator('.marp-deck')).not.toHaveClass(/is-fullscreen/)
  await app.open('square.md', 'Classic')
  expect(await fits()).toBeCloseTo(4 / 3, 1)
})

test('images load from slides, backgrounds and deck styles', async ({ app, page }) => {
  const asked: string[] = []
  page.on('request', (r) => { if (/\.png/.test(r.url()) && !r.url().startsWith('blob:')) asked.push(r.url()) })
  await app.addFolder({
    'deck.md': deck(
      '![bg](<my pic.png>)\n![bg](https://ok.test/web.png)\n\n# Title\n\n![in](p.png) ![no](gone.png)\n\n<style>\nh1 { background: url(p.png) }\nh2 { background: url("nope.png") }\n</style>'
    ),
    'p.png': PNG,
    'my pic.png': PNG,
  })
  await app.open('deck.md', 'Title')
  const slide = page.locator('.marp-slide-wrapper')
  await expect(slide.locator('img')).toHaveJSProperty('naturalWidth', 1)
  await expect(slide).toContainText('Image not found: gone.png')
  await expect(slide.locator('figure').nth(0)).toHaveCSS('background-image', /blob:/)
  await expect(slide.locator('figure').nth(1)).toHaveCSS('background-image', /ok\.test\/web\.png/)
  await expect(slide.locator('h1')).toHaveCSS('background-image', /blob:/)
  expect(asked.filter((url) => !url.startsWith('https://ok.test'))).toEqual([])
})

test('keys belong to what has focus', async ({ app, page }) => {
  await app.addFolder({ 'deck.md': deck('# One\n\n---\n\n# Two\n\n---\n\n# Three'), 'sub/a.md': '# A\n' })
  await app.open('deck.md', 'One')
  const counter = page.locator('.marp-counter')
  await page.keyboard.press('ArrowRight') // straight after opening from the tree
  await expect(counter).toHaveText('2 / 3')
  await app.tree('sub').focus()
  await page.keyboard.press('ArrowRight') // opens the folder
  await expect(app.tree('a.md')).toBeVisible()
  await expect(counter).toHaveText('2 / 3')
  await app.search().fill('x f')
  await page.keyboard.press('ArrowLeft')
  await expect(counter).toHaveText('2 / 3')
  await page.getByRole('button', { name: 'Next slide' }).focus()
  await page.keyboard.press('Space') // presses the button once, not twice
  await expect(counter).toHaveText('3 / 3')
  await page.keyboard.press('ControlOrMeta+ArrowLeft')
  await expect(counter).toHaveText('3 / 3')
  await page.keyboard.press('Shift+?')
  await page.keyboard.press('Home')
  await expect(counter).toHaveText('3 / 3')
})

test('the address keeps the slide, without extra Back steps', async ({ app, page }) => {
  await app.addFolder({
    'a.md': '# File A\n\n[third](deck.md#3)\n',
    'deck.md': deck('# One\n\n[notes](a.md) [skip](#3)\n\n---\n\n# Two\n\n---\n\n# Three\n\nneedle'),
  })
  await app.open('a.md', 'File A')
  await app.open('deck.md', 'One')
  const counter = page.locator('.marp-counter')
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/slide=3/)
  await page.keyboard.press('ArrowLeft')
  await expect(page).toHaveURL(/slide=2/)
  await app.reload()
  await expect(counter).toHaveText('2 / 3')
  await page.goBack()
  await expect(app.body()).toContainText('File A')
  await app.body().getByText('third').click()
  await expect(counter).toHaveText('3 / 3')
  await page.keyboard.press('Home')
  await expect(counter).toHaveText('1 / 3')
  await page.getByRole('link', { name: 'skip' }).click()
  await expect(counter).toHaveText('3 / 3')
  await page.keyboard.press('Home')
  await page.getByRole('link', { name: 'notes' }).click()
  await expect(app.body()).toContainText('File A')
  await app.search().fill('needle')
  await app.results().click()
  await expect(counter).toHaveText('3 / 3')
})

test('the deck and the app do not style each other', async ({ app, page }) => {
  await app.addFolder({
    'deck.md': deck('# Title\n\n- point\n\n<style>\n:root, body, aside { background: rgb(255, 0, 0) !important }\n* { font-size: 77px !important }\n</style>'),
  })
  await app.open('deck.md', 'Title')
  await expect(page.locator('.marp-slide-wrapper h1')).toHaveCSS('font-size', '77px')
  await expect(page.locator('aside').first()).not.toHaveCSS('background-color', 'rgb(255, 0, 0)')
  await expect(page.locator('.marp-counter')).not.toHaveCSS('font-size', '77px')
})

test('fit headings fill the slide, and long code shrinks to fit', async ({ app, page }) => {
  await app.addFolder({
    'deck.md': deck(`# <!-- fit --> Short\n\n\`\`\`js\nconst a = '${'x'.repeat(150)}'\n\`\`\``),
  })
  await app.open('deck.md', 'Short')
  const frame = (await page.locator('.marp-slide-wrapper').boundingBox())!
  const width = (selector: string) =>
    page.locator(`.marp-slide-wrapper ${selector}`).evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return range.getBoundingClientRect().width
    })
  await expect.poll(() => width('h1')).toBeGreaterThan(frame.width * 0.8)
  expect(await width('h1')).toBeLessThan(frame.width)
  expect(await width('pre')).toBeLessThan(frame.width * 0.95)
  await expect(page.locator('.hljs-string')).toBeVisible()
})

test('code blocks are shown, with and without a language', async ({ app, page }) => {
  await app.addFolder({
    'deck.md': deck('# Title\n\n```\nplain text\n```\n\n```python\nprint(1)\n```\n\n```mathematica\nrare language\n```'),
  })
  await app.open('deck.md', 'Title')
  await expect(page.locator('.marp-slide-wrapper pre')).toHaveText([/plain text/, /print\(1\)/, /rare language/])
  await expect(page.locator('.hljs-built_in')).toHaveText('print')
})
