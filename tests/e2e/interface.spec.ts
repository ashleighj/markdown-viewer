import { test, expect } from './app'

// Shortcuts, navigation and appearance.
// Some tests describe features that do not exist yet: tree arrow keys and
// dark mode. Adjust their selectors if the finished design differs.

test('? can be typed in the search box', async ({ app, page }) => {
  await app.search().click()
  await page.keyboard.type('a?b')
  await expect(app.search()).toHaveValue('a?b')
})

test('? can be typed in the URL box', async ({ page, app }) => {
  await expect(app.main()).toContainText('Browse markdown')
  await page.locator('aside').getByRole('button', { name: /Open URL/ }).click()
  const input = page.getByRole('heading', { name: 'Open URL' }).locator('..').locator('input')
  await expect(input).toBeFocused()
  await page.keyboard.type('https://ok.test/a?b')
  await expect(input).toHaveValue('https://ok.test/a?b')
})

test('the sidebar has a Home link', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n' })
  await page.locator('aside').getByRole('link', { name: 'Home' }).click()
  await expect(app.main()).toContainText('Browse markdown')
})

test('the favicon exists', async ({ page, app }) => {
  await expect(app.main()).toContainText('Browse markdown')
  const type = await page.evaluate(async () => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel=icon]')!
    return (await fetch(icon.href)).headers.get('content-type')
  })
  expect(type).toContain('image/')
})

test.fail('the search shortcut works while the sidebar is hidden', async ({ app, page }) => {
  await expect(app.search()).toBeVisible()
  await page.keyboard.press('ControlOrMeta+b')
  await expect(app.search()).toBeHidden()
  await page.keyboard.press('ControlOrMeta+f')
  await expect(app.search()).toBeFocused()
})

test.fail('arrow keys move through the tree', async ({ app, page }) => {
  await app.addFolder({ 'a.md': '# File A\n', 'b.md': '# File B\n' })
  await app.tree('a.md').focus()
  await page.keyboard.press('ArrowDown')
  await expect(app.tree('b.md')).toBeFocused()
})

test('the sidebar can be resized', async ({ page, app }) => {
  await expect(app.main()).toContainText('Browse markdown')
  const handle = page.getByRole('separator', { name: 'Resize sidebar' })
  const width = async () => Math.round((await page.locator('aside').boundingBox())!.width)
  const dragTo = async (x: number) => {
    const box = (await handle.boundingBox())!
    await page.mouse.move(box.x + 2, 300)
    await page.mouse.down()
    await page.mouse.move(x, 320, { steps: 5 })
    await page.mouse.up()
  }
  await dragTo(400)
  expect(await width()).toBe(400)
  await page.mouse.move(500, 300) // released, so it must not follow
  expect(await width()).toBe(400)
  await dragTo(5)
  expect(await width()).toBe(180)
  await dragTo(1_000)
  expect(await width()).toBe(600)
  await handle.press('ArrowLeft')
  expect(await width()).toBe(580)
  await page.reload()
  await expect.poll(width).toBe(580)
  await handle.dblclick()
  expect(await width()).toBe(260)
})

test.fail('dark mode follows the system setting', async ({ page, app }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(app.main()).toContainText('Browse markdown')
  await expect(page.locator('#app > div')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)')
})
