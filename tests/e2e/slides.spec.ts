import { test, expect, PNG } from './app'

// Phase 6: slides.

const deck = (content: string) => `---\nmarp: true\n---\n\n${content}\n`

test.fail('a full slide fits its frame', async ({ app, page }) => {
  await app.addFolder({ 'deck.md': deck(`# Title\n\n${'- point\n'.repeat(8)}- last point`) })
  await app.open('deck.md', 'Title')
  const frame = (await page.locator('.marp-slide-wrapper').boundingBox())!
  const last = (await page.getByText('last point').boundingBox())!
  expect(last.y + last.height).toBeLessThanOrEqual(frame.y + frame.height)
})

test.fail('bullets are visible', async ({ app, page }) => {
  await app.addFolder({ 'deck.md': deck('# Title\n\n- point') })
  await app.open('deck.md', 'Title')
  await expect(page.locator('.marp-slide-wrapper li')).toHaveCSS('list-style-type', 'disc')
})

test.fail('local background images load', async ({ app, page }) => {
  await app.addFolder({ 'deck.md': deck('![bg](p.png)\n\n# Title'), 'p.png': PNG })
  await app.open('deck.md', 'Title')
  // A locator also finds slides inside a shadow root, which phase 6 adds.
  const background = () =>
    page.locator('.marp-slide-wrapper *').evaluateAll((els) =>
      els.map((el) => getComputedStyle(el).backgroundImage).find((image) => image !== 'none')
    )
  await expect.poll(background, { timeout: 2_500 }).toContain('blob:')
})

test.fail('the search shortcut does not start fullscreen', async ({ app, page }) => {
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
